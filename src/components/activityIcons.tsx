import type { ComponentType } from 'react';
import {
  Activity,
  Dumbbell,
  Flower2,
  HeartPulse,
  Mountain,
  PersonArmsSpread,
  PersonCycling,
  PersonRunning,
  PersonSwimming,
  PersonWalking,
  Sailboat,
  Snowflake,
  Trophy,
  Volleyball,
  type LucideProps,
} from 'lucide-react';

/** Icons for Today cards and activity types, by key (keys are stored in settings). */
export const ACTIVITY_ICONS: Record<string, ComponentType<LucideProps>> = {
  strength: Dumbbell,
  run: PersonRunning,
  walk: PersonWalking,
  yoga: Flower2,
  stretch: PersonArmsSpread,
  climb: Mountain,
  bike: PersonCycling,
  swim: PersonSwimming,
  ball: Volleyball,
  sail: Sailboat,
  snow: Snowflake,
  cardio: HeartPulse,
  trophy: Trophy,
  activity: Activity,
};

/** Icon keys offered when making a new activity type. */
export const PICKABLE_ICONS = ['climb', 'bike', 'swim', 'stretch', 'ball', 'sail', 'snow', 'cardio', 'trophy', 'activity', 'run', 'walk', 'yoga', 'strength'];

export function ActivityIcon({ icon, ...props }: { icon: string } & LucideProps) {
  const C = ACTIVITY_ICONS[icon] ?? Activity;
  return <C strokeWidth={1.75} aria-hidden="true" {...props} />;
}
