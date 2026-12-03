import { MediaLibraryAlbum, MediaLibraryData, SliderAlbum, TabGallery, BannerSlider, GalleryDisplayConfig, WideSlider } from '../types';

/** @deprecated No repository callers; active gallery features use galleryRepository and publicGalleryService. */
export const galleryService = {
  initialize(force?: boolean): Promise<void> {
    return Promise.resolve();
  },

  async ensureSeeded(): Promise<void> {},

  getMediaAlbums(type?: 'photo' | 'video'): MediaLibraryAlbum[] {
    return [];
  },

  async saveMediaAlbums(albums: MediaLibraryAlbum[]): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async addMediaAlbum(album: Omit<MediaLibraryAlbum, 'id' | 'itemCount'>, items: string[]): Promise<MediaLibraryAlbum> {
    throw new Error("This feature requires the new local backend.");
  },

  async updateMediaAlbum(album: MediaLibraryAlbum, items?: string[]): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async deleteMediaAlbum(id: string): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  getAlbums(): MediaLibraryAlbum[] {
    return [];
  },

  async addAlbum(album: any, items: string[] = []): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async updateAlbum(album: any, items?: string[]): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async deleteAlbum(id: string): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  getVideoAlbums(): MediaLibraryAlbum[] {
    return [];
  },

  async addVideoAlbum(album: any, items: string[] = []): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async updateVideoAlbum(album: any, items?: string[]): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async deleteVideoAlbum(id: string): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async getAlbumItems(albumId: string): Promise<string[]> {
    return [];
  },

  async _saveDisplayConfig(): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  getActiveSliderAlbum(): SliderAlbum | null {
    return null;
  },

  getSliderAlbums(): SliderAlbum[] {
    return [];
  },

  async saveSliderAlbums(albums: SliderAlbum[]): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async addSliderAlbum(album: Omit<SliderAlbum, 'id' | 'isActive' | 'createdAt'>): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async updateSliderAlbum(album: SliderAlbum): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async deleteSliderAlbum(id: string): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  getActiveBannerSlider(): BannerSlider | null {
    return null;
  },

  getBannerSliders(): BannerSlider[] {
    return [];
  },

  async saveBannerSliders(sliders: BannerSlider[]): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async addBannerSlider(slider: Omit<BannerSlider, 'id' | 'isActive' | 'createdAt'>): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async updateBannerSlider(slider: BannerSlider): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async deleteBannerSlider(id: string): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  getActiveWideSlider(): WideSlider | null {
    return null;
  },

  getWideSliders(): WideSlider[] {
    return [];
  },

  async saveWideSliders(sliders: WideSlider[]): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async addWideSlider(slider: Omit<WideSlider, 'id' | 'isActive' | 'createdAt'>): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async updateWideSlider(slider: WideSlider): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async deleteWideSlider(id: string): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  getActiveTabGallery(type: 'photo' | 'video'): TabGallery | null {
    return null;
  },

  getTabGalleries(): TabGallery[] {
    return [];
  },

  async saveTabGalleries(galleries: TabGallery[]): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async addTabGallery(gallery: Omit<TabGallery, 'id' | 'isActive'>): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async updateTabGallery(gallery: TabGallery): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },

  async deleteTabGallery(id: string): Promise<void> {
    throw new Error("This feature requires the new local backend.");
  },
};
