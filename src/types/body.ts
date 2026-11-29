/** Body circumference sites, all in cm. */
export type BodySite =
  | 'waist'
  | 'hips'
  | 'chest'
  | 'shoulders'
  | 'neck'
  | 'bicepL'
  | 'bicepR'
  | 'thighL'
  | 'thighR'
  | 'calfL'
  | 'calfR';

export type BodyMeasurements = Partial<Record<BodySite, number>>;

export type PhotoPose = 'front' | 'side' | 'back';

export interface BodySettings {
  /** Sites shown in the logger, chips and history, in display order. */
  sites: BodySite[];
  /** Blur photo thumbnails in lists (tap to view full size). */
  blurPhotos: boolean;
}

/**
 * Progress photo metadata plus a small thumbnail. The full-size image lives in a separate
 * document (`progressPhotoData/{id}`) so the gallery never downloads full photos.
 */
export interface ProgressPhoto {
  id: string;
  /** YYYY-MM-DD the photo represents. */
  date: string;
  pose: PhotoPose;
  takenAt: number;
  /** Full image size in px. */
  width: number;
  height: number;
  /** ~240×320 image (WebP or JPEG). */
  thumb: Blob;
  source: 'camera' | 'upload';
  updatedAt: number;
}
