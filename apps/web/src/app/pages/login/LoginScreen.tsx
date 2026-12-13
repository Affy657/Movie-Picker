import LoginPage from '@/features/auth/pages/LoginPage';
import PosterWall from '@/features/movies/components/PosterWall';

export default function LoginScreen() {
  return <LoginPage backdrop={<PosterWall veil="even" />} />;
}
