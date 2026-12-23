import type { ReactNode } from 'react';
import {
  Bell,
  CalendarClock,
  CalendarCheck,
  CalendarPlus,
  CalendarSync,
  Clock,
  Crown,
  Film,
  Flag,
  GalleryVerticalEnd,
  Hourglass,
  ListPlus,
  Mail,
  MailWarning,
  MousePointerClick,
  RefreshCw,
  Shuffle,
  Star,
  TriangleAlert,
  Tv,
  UserPlus,
  Users,
  UserX,
  XCircle,
} from 'lucide-react';
import { ICON_SIZE } from '@/shared/components/iconSize';

export function notifIcon(type: string, size = ICON_SIZE.lg): ReactNode {
  switch (type) {
    case 'newfollower':
      return <UserPlus size={size} aria-hidden />;
    case 'participantjoined':
      return <Users size={size} aria-hidden />;
    case 'movieadded':
      return <Film size={size} aria-hidden />;
    case 'moviepicked':
      return <Shuffle size={size} aria-hidden />;
    case 'moviepickedmanually':
      return <MousePointerClick size={size} aria-hidden />;
    case 'eventdeleted':
      return <XCircle size={size} aria-hidden />;
    case 'eventdatechanged':
      return <CalendarSync size={size} aria-hidden />;
    case 'eventreminder1h':
      return <Clock size={size} aria-hidden />;
    case 'eventreminder24h':
      return <CalendarClock size={size} aria-hidden />;
    case 'eventinvitation':
      return <Mail size={size} aria-hidden />;
    case 'listinvitation':
      return <ListPlus size={size} aria-hidden />;
    case 'groupinvitation':
      return <Users size={size} aria-hidden />;
    case 'groupnight':
      return <CalendarPlus size={size} aria-hidden />;
    case 'grouppoll':
      return <CalendarCheck size={size} aria-hidden />;
    case 'removedfromevent':
      return <UserX size={size} aria-hidden />;
    case 'hostrolereceived':
      return <Crown size={size} aria-hidden />;
    case 'eventpending':
      return <Hourglass size={size} aria-hidden />;
    case 'letterboxdreconciliationpending':
      return <RefreshCw size={size} aria-hidden />;
    case 'yearreview':
      return <GalleryVerticalEnd size={size} aria-hidden />;
    case 'streamingarrival':
      return <Tv size={size} aria-hidden />;
    case 'ratingreminder':
      return <Star size={size} aria-hidden />;
    case 'photoreported':
      return <Flag size={size} aria-hidden />;
    case 'notificationfailed':
      return <TriangleAlert size={size} aria-hidden />;
    case 'moderationemailfailed':
      return <MailWarning size={size} aria-hidden />;
    case 'accountcreated':
      return <UserPlus size={size} aria-hidden />;
    default:
      return <Bell size={size} aria-hidden />;
  }
}
