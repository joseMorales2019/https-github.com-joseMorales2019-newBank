
export type LoanStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'PAID' | 'DEFAULTED' | 'VERIFIED';
export type SavingStatus = 'PENDING' | 'ACTIVE' | 'RETURNED' | 'RETURN_REQUESTED';

export interface UserProfile {
  id: string;
  full_name: string;
  dui: string;
  password?: string;
  email: string;
  phone: string;
  address: string;
  workplace?: string;
  bank_account?: string;
  is_admin: boolean;
  reliability_score: number; // Ahora de 0 a 300
  created_at: string;
  profile_image_url?: string;
  dui_url?: string;
  is_hidden?: boolean;
  consecutive_payments?: number;
}

export interface Loan {
  id: string;
  user_id: string;
  amount: number;
  status: LoanStatus;
  due_date: string;
  created_at: string;
  approved_at?: string;
  payment_voucher_url?: string;
  analysis_score?: number;
  analysis_summary?: string;
  user_profile?: UserProfile;
}

export interface Saving {
  id: string;
  user_id: string;
  amount: number;
  status: SavingStatus;
  voucher_url: string;
  return_voucher_url?: string;
  deposit_date: string;
  deposit_time: string;
  depositor_name: string;
  depositor_dui: string;
  approved_at?: string;
  created_at: string;
  user?: UserProfile;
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