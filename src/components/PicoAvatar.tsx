import React from 'react';

export type PicoMood =
  | 'normal'
  | 'curious'
  | 'sad'
  | 'happy'
  | 'thumbsUp'
  | 'drink'
  | 'relax'
  | 'walk'
  | 'peek'
  | 'sleep'
  | 'think'
  | 'grumpy'
  | 'cry'
  | 'love'
  | 'celebrate'
  | 'stand';

const PICO_IMAGE_MAP: Record<PicoMood, string> = {
  normal: '/assets/pico/pico_normal_big.png',
  curious: '/assets/pico/pico_curious_up.png',
  sad: '/assets/pico/pico_sad.png',
  happy: '/assets/pico/pico_happy_jump.png',
  thumbsUp: '/assets/pico/pico_thumbs_up.png',
  drink: '/assets/pico/pico_drink.png',
  relax: '/assets/pico/pico_relax_music.png',
  walk: '/assets/pico/pico_walk_bag.png',
  peek: '/assets/pico/pico_peek_leaf.png',
  sleep: '/assets/pico/pico_sleep.png',
  think: '/assets/pico/pico_think.png',
  grumpy: '/assets/pico/pico_grumpy.png',
  cry: '/assets/pico/pico_cry.png',
  love: '/assets/pico/pico_love.png',
  celebrate: '/assets/pico/pico_celebrate.png',
  stand: '/assets/pico/pico_stand.png',
};

interface PicoAvatarProps {
  mood?: PicoMood;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PicoAvatarProps['size']>, string> = {
  xs: 'w-10 h-10',
  sm: 'w-14 h-14',
  md: 'w-20 h-20',
  lg: 'w-28 h-28',
  xl: 'w-32 h-32',
};

export const PicoAvatar: React.FC<PicoAvatarProps> = ({
  mood = 'normal',
  size = 'md',
  className = '',
}) => {
  return (
    <img
      src={PICO_IMAGE_MAP[mood]}
      alt={`Pico ${mood}`}
      className={`${SIZE_CLASSES[size]} object-contain bg-transparent border-0 outline-none select-none shrink-0 ${className}`}
      draggable={false}
    />
  );
};
