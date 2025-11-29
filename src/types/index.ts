export interface Teacher {
  /**
   * Backend user ID (UUID as string) or legacy numeric ID from demo data.
   */
  id: string | number;
  name: string;
  mobile: string;
  school: string;
  branch: string;
  /**
   * Human readable class label used in S3 folder structure (e.g. "Nursery A").
   */
  class: string;
  /** Demo-only OTP from local data source; not used with real backend auth. */
  otp?: string;
  email: string;
  avatar?: string;
  /** Optional backend identifiers for scoping API calls. */
  schoolId?: string;
  branchId?: string;
}

export interface AuthResponse {
  success: boolean;
  teacher?: Teacher;
  message?: string;
  error?: string;
  otp?: string;
}

export interface S3Config {
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  s3Bucket: string;
}
