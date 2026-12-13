
import api from './api';
import type {
  LoginInput,
  LoginResponse,
  RegisterInput,
  User,
} from '../types/user';

export async function loginUser(
  data: LoginInput,
): Promise<LoginResponse> {
  const response = await api.post<LoginResponse>('/auth/login', data);
  return response.data;
}

export async function registerUser(
  data: RegisterInput,
): Promise<User> {
  const response = await api.post<User>('/auth/register', data);
  return response.data;
}

export async function getCurrentUser(): Promise<User> {
  const response = await api.get<User>('/auth/me');
  return response.data;
}
