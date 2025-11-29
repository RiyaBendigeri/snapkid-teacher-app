import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { StackNavigationProp } from '@react-navigation/stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { Teacher } from '../types';
import { API_BASE_URL, apiFetch, saveTokens, clearTokens } from '../utils/api';

type LoginScreenNavigationProp = StackNavigationProp<RootStackParamList, 'Login'>;

interface LoginScreenProps {
  navigation: LoginScreenNavigationProp;
}

type Step = 'phone' | 'otp';

const LoginScreen: React.FC<LoginScreenProps> = ({ navigation }) => {
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState<string[]>(['', '', '', '', '', '']);
  const [isLoading, setIsLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const otpRefs = useRef<Array<TextInput | null>>([]);

  // Try to restore existing session on mount
  useEffect(() => {
    const bootstrap = async () => {
      try {
        const profile = await apiFetch('/users/me/profile');
        if (profile && profile.id) {
          const teacher = await buildTeacherFromProfile(profile);
          navigation.replace('Main', { teacher });
          return;
        }
      } catch (err) {
        // Any failure just falls back to login screen
        await clearTokens();
      } finally {
        setInitializing(false);
      }
    };

    bootstrap();
  }, [navigation]);

  const buildTeacherFromProfile = async (profile: any): Promise<Teacher> => {
    const schoolId = profile.school_id;
    const branchId = profile.assigned_branch_id;

    let schoolName = '';
    let branchName = '';

    try {
      if (schoolId) {
        const school = await apiFetch(`/schools/${schoolId}`);
        schoolName = school?.name ?? '';
      }
    } catch (e) {
      console.warn('Failed to load school details', e);
    }

    try {
      if (branchId) {
        const branch = await apiFetch(`/branches/${branchId}`);
        branchName = branch?.name ?? '';
      }
    } catch (e) {
      console.warn('Failed to load branch details', e);
    }

    return {
      id: profile.id,
      name: profile.name,
      mobile: profile.phone,
      email: profile.email ?? '',
      school: schoolName,
      branch: branchName,
      class: 'Default',
      schoolId: schoolId ?? undefined,
      branchId: branchId ?? undefined,
    };
  };

  const handleSendOtp = async () => {
    if (!phone.trim()) {
      Alert.alert('Error', 'Please enter your registered mobile number');
      return;
    }
    if (phone.trim().length !== 10) {
      Alert.alert('Error', 'Mobile number must be 10 digits');
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.detail || 'Failed to send OTP';
        Alert.alert('Login failed', msg);
        return;
      }
      setStep('otp');
    } catch (e) {
      console.error('OTP send error', e);
      Alert.alert('Network error', 'Unable to reach server');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    const otpString = otp.join('');
    if (otpString.length !== 6) {
      Alert.alert('Error', 'Please enter the 6-digit OTP');
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/auth/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, otp: otpString }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.detail || 'Invalid OTP';
        Alert.alert('Login failed', msg);
        return;
      }

      await saveTokens(data.access_token, data.refresh_token ?? null);
      const profile = await apiFetch('/users/me/profile');
      const teacher = await buildTeacherFromProfile(profile);
      Alert.alert('Success', 'Login successful');
      navigation.replace('Main', { teacher });
    } catch (e) {
      console.error('Verify OTP error', e);
      Alert.alert('Network error', 'Unable to verify OTP');
    } finally {
      setIsLoading(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;

    const next = [...otp];
    next[index] = value;
    setOtp(next);

    if (value && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyPress = (index: number, key: string) => {
    if (key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  if (initializing) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1976D2" />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.gradientBackground}>
        <ScrollView contentContainerStyle={styles.scrollContainer}>
          <View style={styles.card}>
            {/* Logo + App name */}
            <View style={styles.logoRow}>
              <View style={styles.logoBox}>
                <Text style={styles.logoLetter}>S</Text>
              </View>
              <Text style={styles.logoText}>SnapKid-Teacher</Text>
            </View>

            {step === 'phone' && (
              <>
                <Text style={styles.heading}>Welcome back</Text>
                <Text style={styles.subHeading}>
                  To login, please enter your registered mobile number.
                </Text>

                <View style={styles.fieldGroup}>
                  <View style={styles.phoneInputWrapper}>
                    <Text style={styles.countryCode}>+91</Text>
                    <TextInput
                      style={styles.phoneInput}
                      placeholder="Registered Mobile Number"
                      keyboardType="phone-pad"
                      maxLength={10}
                      value={phone}
                      onChangeText={setPhone}
                    />
                  </View>

                  <TouchableOpacity
                    style={[styles.primaryButton, (!phone.trim() || isLoading) && styles.primaryButtonDisabled]}
                    onPress={handleSendOtp}
                    disabled={!phone.trim() || isLoading}
                  >
                    <Text style={styles.primaryButtonText}>
                      {isLoading ? 'Sending...' : 'CONTINUE'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {step === 'otp' && (
              <>
                <Text style={styles.heading}>OTP Verification</Text>
                <Text style={styles.infoText}>
                  We have sent an OTP on mobile number {phone}.{' '}
                  <Text style={styles.changeLink} onPress={() => setStep('phone')}>
                    Change
                  </Text>
                </Text>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Enter OTP</Text>
                  <View style={styles.otpRow}>
                    {otp.map((digit, idx) => (
                      <TextInput
                        key={idx}
                        ref={ref => (otpRefs.current[idx] = ref)}
                        style={styles.otpInput}
                        keyboardType="number-pad"
                        maxLength={1}
                        value={digit}
                        onChangeText={val => handleOtpChange(idx, val)}
                        onKeyPress={({ nativeEvent }) =>
                          handleOtpKeyPress(idx, nativeEvent.key)
                        }
                      />
                    ))}
                  </View>

                  <TouchableOpacity
                    style={styles.linkButton}
                    onPress={handleSendOtp}
                    disabled={isLoading}
                  >
                    <Text style={styles.linkButtonText}>Resend OTP</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.primaryButton,
                      (otp.join('').length !== 6 || isLoading) && styles.primaryButtonDisabled,
                    ]}
                    onPress={handleVerifyOtp}
                    disabled={otp.join('').length !== 6 || isLoading}
                  >
                    <Text style={styles.primaryButtonText}>
                      {isLoading ? 'Verifying...' : 'LOGIN'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  gradientBackground: {
    flex: 1,
    backgroundColor: '#ECB9FF',
  },
  scrollContainer: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 600,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  logoBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#1976D2',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  logoLetter: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  logoText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333333',
  },
  heading: {
    fontSize: 24,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  subHeading: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 32,
  },
  fieldGroup: {
    marginTop: 8,
  },
  phoneInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#D1D5DB',
    marginBottom: 24,
  },
  countryCode: {
    fontSize: 16,
    color: '#111827',
    marginRight: 8,
  },
  phoneInput: {
    flex: 1,
    paddingVertical: 8,
    fontSize: 16,
    color: '#111827',
  },
  primaryButton: {
    backgroundColor: '#1976D2',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  primaryButtonDisabled: {
    backgroundColor: '#9AC3F5',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  infoText: {
    fontSize: 14,
    color: '#4B5563',
    marginBottom: 24,
  },
  changeLink: {
    color: '#1976D2',
    fontWeight: '500',
  },
  label: {
    fontSize: 14,
    color: '#374151',
    marginBottom: 8,
  },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  otpInput: {
    width: 44,
    height: 44,
    borderBottomWidth: 2,
    borderBottomColor: '#D1D5DB',
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
  },
  linkButton: {
    marginBottom: 16,
  },
  linkButtonText: {
    color: '#1976D2',
    fontSize: 14,
    fontWeight: '500',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 8,
    fontSize: 16,
    color: '#4B5563',
  },
});

export default LoginScreen;
