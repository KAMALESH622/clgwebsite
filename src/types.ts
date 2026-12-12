export type UserRole = 'admin' | 'faculty' | 'student';

export interface AuthUser {
  id: number;
  full_name: string;
  username: string;
  email: string;
  phone: string;
  role: UserRole;
  department_id: number | null;
  status: 'active' | 'pending' | 'inactive' | 'rejected';
}

export interface Department {
  id: number;
  code: string;
  name: string;
  head_name: string;
  building: string;
  established_year: number;
  student_count?: number;
  faculty_count?: number;
  course_count?: number;
}

export interface NotificationItem {
  id: number;
  user_id: number;
  title: string;
  message: string;
  type: string;
  is_read: number;
  created_at: string;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  content: string;
  category: string;
  target_role: 'all' | 'student' | 'faculty';
  author_id: number;
  author_name: string;
  is_important: number;
  published_at: string;
}
