// A phone photo has 12 megapixels or more. A smaller copy is sent faster, opens faster for everyone,
// and is still sharp enough to read a printed list. Returns the same file if there is nothing to gain.
const SMALL_ENOUGH = 300 * 1024; // bytes

export async function shrinkPhoto(file, longestSide) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const picture = await createImageBitmap(file).catch(() => null); // also turns the photo the right way up
  if (!picture) return file; // the server says what is wrong with it

  const scale = longestSide / Math.max(picture.width, picture.height);
  if (scale >= 1 && file.size <= SMALL_ENOUGH) return file;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * Math.min(1, scale));
  canvas.height = Math.round(picture.height * Math.min(1, scale));
  canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();

  const isPng = file.type === 'image/png'; // a logo can have clear parts, which JPEG cannot store
  const blob = await new Promise((resolve) => { canvas.toBlob(resolve, isPng ? 'image/png' : 'image/jpeg', 0.85); });
  if (!blob || (scale >= 1 && blob.size >= file.size)) return file;
  return new File([blob], file.name.replace(/\.\w+$/, isPng ? '.png' : '.jpg'), { type: blob.type });
}
