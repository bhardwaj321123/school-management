import { createContext, useContext } from 'react';
import { useFetch } from './useFetch.js';

const PhotoContext = createContext({});

// Which people have a photo: { userId: file name }. Avatar uses it, so a new photo shows everywhere at once.
export function PhotoProvider({ children }) {
  const { data } = useFetch('/photos');
  return <PhotoContext value={data ?? {}}>{children}</PhotoContext>;
}

export const usePhoto = (userId) => useContext(PhotoContext)[userId];
