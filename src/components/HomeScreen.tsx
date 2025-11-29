import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView, TextInput } from 'react-native';
import { RouteProp } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import * as ImagePicker from 'expo-image-picker';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { Teacher } from '../types';
import { TabParamList } from '../navigation/AppNavigator';
import { uploadToS3 } from '../utils/s3Upload';
import { apiFetch } from '../utils/api';

type HomeScreenRouteProp = RouteProp<TabParamList, 'Home'>;
type HomeScreenNavProp = BottomTabNavigationProp<TabParamList, 'Home'>;

interface HomeScreenProps {
  route: HomeScreenRouteProp;
  navigation: HomeScreenNavProp;
}

const HomeScreen: React.FC<HomeScreenProps> = ({ route, navigation }) => {
  const teacher = route?.params?.teacher as Teacher | undefined;
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [studentForm, setStudentForm] = useState({
    name: '',
    dateOfBirth: '',
    gender: '',
    fatherName: '',
    fatherPhone: '',
    motherName: '',
    motherPhone: '',
  });
  const [branches, setBranches] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [schoolName, setSchoolName] = useState(teacher?.school || '');

  useEffect(() => {
    const loadMeta = async () => {
      try {
        if (!teacher) return;
        // School name can come from profile or be refreshed from backend later if needed
        if (teacher.school) {
          setSchoolName(teacher.school);
        }

        const data = await apiFetch('/branches');
        const list = Array.isArray(data) ? data : data.branches || [];
        setBranches(list.map((b: any) => ({ id: b.id, name: b.name })));
        if (list.length === 1) {
          setSelectedBranchId(list[0].id);
        }
      } catch (e) {
        console.error('Failed to load branches', e);
      }
    };

    loadMeta();
  }, [teacher]);

  const handleBulkUpload = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert('Permission required', 'Please allow gallery access to select photos.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        allowsMultipleSelection: true,
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.8,
        selectionLimit: 0,
      });

      if (result.canceled) return;

      const assets = (result as any).assets as Array<{ uri: string }>;
      if (!assets || assets.length === 0) return;

      if (!teacher) {
        Alert.alert('Error', 'No teacher context found. Please re-login.');
        return;
      }

      let successCount = 0;
      for (let i = 0; i < assets.length; i++) {
        const asset = assets[i];
        try {
          const response = await fetch(asset.uri);
          const blob = await response.blob();
          await uploadToS3(blob, teacher.school, teacher.branch, teacher.class, teacher.id, i + 1);
          successCount += 1;
        } catch (e) {
          console.warn('Bulk upload failed for', asset.uri, e);
        }
      }

      Alert.alert('Bulk Upload', `Uploaded ${successCount} of ${assets.length} photos.`);
    } catch (error) {
      console.error('Bulk upload error:', error);
      Alert.alert('Error', 'Failed to complete bulk upload.');
    }
  };

  const handleRegisterStudent = async () => {
    if (!teacher) {
      Alert.alert('Error', 'No teacher context found. Please re-login.');
      return;
    }
    if (!selectedBranchId) {
      Alert.alert('Validation', 'Please select a branch for the student.');
      return;
    }

    const { name, dateOfBirth, gender, fatherName, fatherPhone, motherName, motherPhone } = studentForm;

    if (!name.trim() || !dateOfBirth.trim()) {
      Alert.alert('Validation', 'Please enter student name and date of birth.');
      return;
    }

    const dob = new Date(dateOfBirth);
    if (isNaN(dob.getTime())) {
      Alert.alert('Validation', 'Date of birth must be in YYYY-MM-DD format.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        date_of_birth: dob.toISOString(),
        gender: gender.trim() || null,
        father_name: fatherName.trim() || null,
        father_phone: fatherPhone.trim() || null,
        mother_name: motherName.trim() || null,
        mother_phone: motherPhone.trim() || null,
        medical_notes: null,
        branch_id: selectedBranchId,
        school_id: teacher.schoolId ?? undefined,
      };

      await apiFetch('/students', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      Alert.alert('Success', 'Student registered successfully.');
      setStudentForm({
        name: '',
        dateOfBirth: '',
        gender: '',
        fatherName: '',
        fatherPhone: '',
        motherName: '',
        motherPhone: '',
      });
      setShowRegisterForm(false);
    } catch (err: any) {
      console.error('Student registration failed', err);
      const detail = err?.data?.detail || 'Failed to register student.';
      Alert.alert('Error', String(detail));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <Text style={styles.welcome}>Welcome{teacher ? `, ${teacher.name}` : ''}!</Text>

        {teacher && (
          <View style={styles.infoCard}>
            <Text style={styles.infoLine}>
              <Text style={styles.infoLabel}>School: </Text>
              <Text style={styles.infoValue}>{schoolName || '-'} </Text>
            </Text>
            <Text style={styles.infoLine}>
              <Text style={styles.infoLabel}>Branch: </Text>
              <Text style={styles.infoValue}>
                {branches.find(b => b.id === selectedBranchId)?.name || 'Select below'}
              </Text>
            </Text>
            <Text style={styles.infoLine}>
              <Text style={styles.infoLabel}>Class: </Text>
              <Text style={styles.infoValue}>{teacher.class || '-'} </Text>
            </Text>
          </View>
        )}

        <View style={styles.actionsRow}>
          <TouchableOpacity style={styles.actionCard} onPress={() => setShowRegisterForm(true)}>
            <Icon name="person-add" size={28} color="#1976D2" />
            <Text style={styles.actionTitle}>Register Student</Text>
            <Text style={styles.actionSubtitle}>Add a new child to your branch</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionCard}
            onPress={() => teacher && navigation.navigate('Camera', { teacher })}
          >
            <Icon name="photo-camera" size={28} color="#1976D2" />
            <Text style={styles.actionTitle}>Capture Photo</Text>
            <Text style={styles.actionSubtitle}>Open camera to click & upload</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.wideActionCard} onPress={handleBulkUpload}>
          <View style={styles.wideActionContent}>
            <Icon name="photo-library" size={28} color="#1976D2" />
            <View style={styles.wideActionTextWrapper}>
              <Text style={styles.actionTitle}>Upload from Gallery</Text>
              <Text style={styles.actionSubtitle}>Select and upload multiple photos</Text>
            </View>
          </View>
        </TouchableOpacity>

        {showRegisterForm && (
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>Register Student</Text>

            <TextInput
              style={styles.input}
              placeholder="Student Name"
              value={studentForm.name}
              onChangeText={name => setStudentForm(prev => ({ ...prev, name }))}
            />
            <TextInput
              style={styles.input}
              placeholder="Date of Birth (YYYY-MM-DD)"
              value={studentForm.dateOfBirth}
              onChangeText={dateOfBirth => setStudentForm(prev => ({ ...prev, dateOfBirth }))}
            />
            <TextInput
              style={styles.input}
              placeholder="Gender"
              value={studentForm.gender}
              onChangeText={gender => setStudentForm(prev => ({ ...prev, gender }))}
            />
            <TextInput
              style={styles.input}
              placeholder="Father Name"
              value={studentForm.fatherName}
              onChangeText={fatherName => setStudentForm(prev => ({ ...prev, fatherName }))}
            />
            <TextInput
              style={styles.input}
              placeholder="Father Mobile Number"
              keyboardType="phone-pad"
              value={studentForm.fatherPhone}
              onChangeText={fatherPhone => setStudentForm(prev => ({ ...prev, fatherPhone }))}
            />
            <TextInput
              style={styles.input}
              placeholder="Mother Name"
              value={studentForm.motherName}
              onChangeText={motherName => setStudentForm(prev => ({ ...prev, motherName }))}
            />
            <TextInput
              style={styles.input}
              placeholder="Mother Mobile Number"
              keyboardType="phone-pad"
              value={studentForm.motherPhone}
              onChangeText={motherPhone => setStudentForm(prev => ({ ...prev, motherPhone }))}
            />

            {teacher && (
              <View style={styles.readonlyRow}>
                <View style={styles.readonlyField}>
                  <Text style={styles.readonlyLabel}>School</Text>
                  <Text style={styles.readonlyValue}>{schoolName || '-'}</Text>
                </View>
                <View style={styles.readonlyField}>
                  <Text style={styles.readonlyLabel}>Branch</Text>
                  <Text style={styles.readonlyValue}>
                    {branches.find(b => b.id === selectedBranchId)?.name || 'Select below'}
                  </Text>
                </View>
              </View>
            )}

            {/* Branch selection chips */}
            {branches.length > 0 && (
              <View style={{ marginTop: 8, marginBottom: 4 }}>
                <Text style={styles.readonlyLabel}>Select Branch</Text>
                <View style={styles.branchChipsRow}>
                  {branches.map(b => (
                    <TouchableOpacity
                      key={b.id}
                      style={[
                        styles.branchChip,
                        selectedBranchId === b.id && styles.branchChipSelected,
                      ]}
                      onPress={() => setSelectedBranchId(b.id)}
                    >
                      <Text
                        style={
                          selectedBranchId === b.id
                            ? styles.branchChipTextSelected
                            : styles.branchChipText
                        }
                      >
                        {b.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            <View style={styles.formButtonsRow}>
              <TouchableOpacity
                style={[styles.secondaryButton, submitting && styles.disabledButton]}
                onPress={() => setShowRegisterForm(false)}
                disabled={submitting}
              >
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.primaryButton, submitting && styles.primaryButtonDisabled]}
                onPress={handleRegisterStudent}
                disabled={submitting}
              >
                <Text style={styles.primaryButtonText}>
                  {submitting ? 'Saving...' : 'Save Student'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  scrollContainer: {
    padding: 16,
  },
  welcome: {
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 12,
    color: '#111827',
  },
  infoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  infoLine: {
    marginBottom: 4,
  },
  infoLabel: {
    fontSize: 14,
    color: '#6B7280',
  },
  infoValue: {
    fontSize: 14,
    color: '#111827',
    fontWeight: '500',
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  actionCard: {
    flex: 1,
    marginRight: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  actionTitle: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  actionSubtitle: {
    marginTop: 4,
    fontSize: 12,
    color: '#6B7280',
  },
  wideActionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  wideActionContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  wideActionTextWrapper: {
    marginLeft: 12,
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  formTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
    color: '#111827',
  },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    marginBottom: 10,
    backgroundColor: '#FFFFFF',
  },
  readonlyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  readonlyField: {
    flex: 1,
    marginRight: 8,
  },
  readonlyLabel: {
    fontSize: 12,
    color: '#6B7280',
  },
  readonlyValue: {
    fontSize: 14,
    color: '#111827',
    fontWeight: '500',
  },
  branchChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 4,
  },
  branchChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    marginRight: 8,
    marginTop: 6,
    backgroundColor: '#FFFFFF',
  },
  branchChipSelected: {
    backgroundColor: '#1976D2',
    borderColor: '#1976D2',
  },
  branchChipText: {
    fontSize: 12,
    color: '#374151',
  },
  branchChipTextSelected: {
    fontSize: 12,
    color: '#FFFFFF',
    fontWeight: '500',
  },
  formButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 12,
  },
  secondaryButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    marginRight: 8,
  },
  secondaryButtonText: {
    fontSize: 14,
    color: '#374151',
  },
  primaryButton: {
    backgroundColor: '#1976D2',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  primaryButtonDisabled: {
    backgroundColor: '#9AC3F5',
  },
  disabledButton: {
    opacity: 0.7,
  },
});

export default HomeScreen;
