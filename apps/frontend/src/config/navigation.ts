import { Plus } from 'lucide-react';
import {
  VelocityHomeIcon,
  VelocitySessionsIcon,
  VelocityProgressIcon,
  VelocityProfileIcon,
} from '../components/brand/BrandIcons';

export const primaryNavigation = [
  {
    key: 'home',
    label: 'Início',
    href: '/',
    icon: VelocityHomeIcon,
  },
  {
    key: 'sessions',
    label: 'Sessões',
    href: '/sessions',
    icon: VelocitySessionsIcon,
  },
  {
    key: 'create',
    label: 'Registrar',
    action: 'open-session-creator' as const,
    icon: Plus,
  },
  {
    key: 'progress',
    label: 'Progresso',
    href: '/progress',
    icon: VelocityProgressIcon,
  },
  {
    key: 'profile',
    label: 'Perfil',
    href: '/profile',
    icon: VelocityProfileIcon,
  },
] as const;
