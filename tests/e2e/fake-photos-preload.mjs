import { withFakePhotos } from "../fake-photos.mjs";
globalThis.fetch = withFakePhotos(globalThis.fetch);
