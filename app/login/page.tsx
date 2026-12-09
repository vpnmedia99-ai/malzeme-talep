import type { Metadata } from 'next';
import LoginForm from './LoginForm';

export const metadata: Metadata = {
  title: 'Giriş – Malzeme Talep',
};

export default function LoginPage() {
  return <LoginForm />;
}
