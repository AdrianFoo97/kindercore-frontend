import {
  faBell, faBookOpen, faBroom, faCarSide, faClipboardList, faFlag, faMugHot, faPersonWalking, faPhone,
  faShieldHalved, faThumbtack, faUsers, faUtensils, type IconDefinition,
} from '@fortawesome/free-solid-svg-icons';

// Operations Planner → the icons a task can show on the timetable (so tasks
// stand apart from lessons). Saved by key; a task with none shows the pin.

export const TASK_ICONS: { key: string; label: string; icon: IconDefinition }[] = [
  { key: 'mug', label: 'Break', icon: faMugHot },
  { key: 'meal', label: 'Meal', icon: faUtensils },
  { key: 'clipboard', label: 'Admin', icon: faClipboardList },
  { key: 'flag', label: 'Duty', icon: faFlag },
  { key: 'shield', label: 'Safety', icon: faShieldHalved },
  { key: 'book', label: 'Teaching', icon: faBookOpen },
  { key: 'people', label: 'Meeting', icon: faUsers },
  { key: 'phone', label: 'Calls', icon: faPhone },
  { key: 'bell', label: 'Bell / gate', icon: faBell },
  { key: 'walk', label: 'Outdoor', icon: faPersonWalking },
  { key: 'car', label: 'Transport', icon: faCarSide },
  { key: 'broom', label: 'Cleaning', icon: faBroom },
];

/** The default for a task with no icon chosen. */
export const DEFAULT_TASK_ICON = faThumbtack;

export const taskIcon = (key: string | null | undefined): IconDefinition => TASK_ICONS.find(i => i.key === key)?.icon ?? DEFAULT_TASK_ICON;
