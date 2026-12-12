import RegisterPage from '@/features/auth/pages/RegisterPage';
import PosterWall from '@/features/movies/components/PosterWall';

export default function RegisterScreen() {
  return <RegisterPage backdrop={<PosterWall veil="even" />} />;
}
