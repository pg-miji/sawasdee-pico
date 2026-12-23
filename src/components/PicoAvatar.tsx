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

const PICO_ASSET_BASE = `${import.meta.env.BASE_URL}assets/pico/`;

const PICO_IMAGE_MAP: Record<PicoMood, string> = {
  normal: `${PICO_ASSET_BASE}pico_normal_big.png`,
  curious: `${PICO_ASSET_BASE}pico_curious_up.png`,
  sad: `${PICO_ASSET_BASE}pico_sad.png`,
  happy: `${PICO_ASSET_BASE}pico_happy_jump.png`,
  thumbsUp: `${PICO_ASSET_BASE}pico_thumbs_up.png`,
  drink: `${PICO_ASSET_BASE}pico_drink.png`,
  relax: `${PICO_ASSET_BASE}pico_relax_music.png`,
  walk: `${PICO_ASSET_BASE}pico_walk_bag.png`,
  peek: `${PICO_ASSET_BASE}pico_peek_leaf.png`,
  sleep: `${PICO_ASSET_BASE}pico_sleep.png`,
  think: `${PICO_ASSET_BASE}pico_think.png`,
  grumpy: `${PICO_ASSET_BASE}pico_grumpy.png`,
  cry: `${PICO_ASSET_BASE}pico_cry.png`,
  love: `${PICO_ASSET_BASE}pico_love.png`,
  celebrate: `${PICO_ASSET_BASE}pico_happy_jump.png`,
  stand: `${PICO_ASSET_BASE}pico_stand.png`,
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
