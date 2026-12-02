import {describeBitmap} from './duohong-vision.js';

self.onmessage = ({data: bitmap}) => {
  try {
    self.postMessage({descriptor: describeBitmap(bitmap, 'order')});
  } catch (error) {
    self.postMessage({error: error.message});
  } finally {
    bitmap.close();
  }
};
