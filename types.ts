
export type LoanStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'PAID' | 'DEFAULTED' | 'VERIFIED';

export interface UserProfile {
  id: string;
  full_name: string;
  dui: string;
  email: string;
  phone: string;
  address: string;
  workplace?: string;
  bank_account?: string;
  is_admin: boolean;
  reliability_score: number;
  created_at: string;
  profile_image_url?: string;
  dui_url?: string;
  is_hidden?: boolean;
}

export interface Loan {
  id: string;
  user_id: string;
  amount: number;
  status: LoanStatus;
  due_date: string;
  created_at: string;
  analysis_score?: number;
  analysis_summary?: string;
  user_profile?: UserProfile;
}

export interface Reference {
  id: string;
  applicant_id: string;
  referrer_id: string;
  is_trustworthy: boolean;
  comments: string;
  created_at: string;
}

export interface Defaulter {
  id: string;
  name: string;
  address_general: string;
  workplace: string;
  due_date: string;
  amount: number;
}
