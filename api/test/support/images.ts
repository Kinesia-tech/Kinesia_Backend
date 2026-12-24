const decode = (base64: string) => Buffer.from(base64, 'base64');

/** Real 2x2 images. */
export const IMAGES = {
  'image/png': decode(
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGM8IRfFwMDAxAAGAA+YAURpO7lOAAAAAElFTkSuQmCC',
  ),
  'image/webp': decode(
    'UklGRjQAAABXRUJQVlA4ICgAAABQAQCdASoCAAIAAUAmJaAABDOAAP7wmyP//ucD//ZwP/9nA/iQAAAA',
  ),
  'image/jpeg': decode(
    '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAKBueIx4ZKCMgoy0qqC+8P//8Nzc8P//////////////////////////////////////////////////////////2wBDAaq0tPDS8P//////////////////////////////////////////////////////////////////////////////wAARCAACAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAL/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAP/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCQBR//2Q==',
  ),
} as const;
