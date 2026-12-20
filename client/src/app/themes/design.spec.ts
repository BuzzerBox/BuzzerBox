import {IScreenDesign, isScreenDesign, isSnapshot} from '../../../../shared/shared';
import {lowContrast, PALETTES, variables} from './design';
import {ScreenThemeHelper} from './screen-theme.helper';
import {processImage, targetSize} from './theme-images';

describe('Custom screen designs', () => {
  let design: IScreenDesign;

  beforeEach(() => {
    design = {base: 'daylight', name: 'Sommerfest', colors: {}, quality: {}};
  });

  it('[CU0297] inherits the full base and derives supporting colors without changing the podium', () => {
    const base = variables('daylight');
    expect(variables(design.base, design)).toEqual(base);
    design.colors = {background: '#121212', surface: '#221143', brand: '#ff00ee'};
    const result = variables(design.base, design);
    for (const key of ['bg', 'surface', 'border', 'track', 'shadow', 'brand-light']) {
      expect(result[key]).not.toBe(base[key]);
    }
    for (const key of ['correct', 'wrong', 'gold', 'silver', 'bronze']) {
      expect(result[key]).toBe(base[key]);
    }
    design.colors.gold = '#ffeeaa';
    expect(variables(design.base, design).gold).toBe('#ffeeaa');
  });

  it('[CU0298] removes previous overrides when switching back to a built-in theme', () => {
    const root = document.documentElement;
    const previous = ScreenThemeHelper.getStored();
    const attribute = root.getAttribute('data-screen-theme');
    try {
      design.colors.text = '#123456';
      ScreenThemeHelper.apply('daylight', {design, images: {}});
      expect(root.style.getPropertyValue('--bb-text')).toBe('#123456');
      ScreenThemeHelper.apply('classic');
      expect(root.style.getPropertyValue('--bb-text')).toBe('');
      expect(root.getAttribute('data-screen-theme')).toBe('classic');
    } finally {
      ScreenThemeHelper.apply(previous.id);
      if (attribute === null) {
        root.removeAttribute('data-screen-theme');
      } else {
        root.setAttribute('data-screen-theme', attribute);
      }
    }
  });

  it('[CU0299] warns about low contrast without rejecting the chosen colors', () => {
    design.colors.text = PALETTES.daylight.surface;
    expect(lowContrast(design)).toContain('surface');
    expect(isScreenDesign(design)).toBeTrue();
    design.colors.text = 'url(https://example.invalid)';
    expect(isScreenDesign(design)).toBeFalse();
    design.colors = {};
    expect(isSnapshot({design, images: {logo: '../outside.png'}})).toBeFalse();
  });

  it('[CU0300] fits landscape and portrait images without enlarging smaller files', () => {
    expect(targetSize('logo', 'standard', 3000, 1500)).toEqual({width: 1024, height: 512});
    expect(targetSize('logo', 'high', 1500, 3000)).toEqual({width: 1024, height: 2048});
    expect(targetSize('background', 'high', 4320, 7680)).toEqual({width: 2160, height: 3840});
    expect(targetSize('background', 'standard', 3840, 2160)).toEqual({width: 1920, height: 1080});
    expect(targetSize('background', 'original', 7680, 4320)).toEqual({width: 7680, height: 4320});
    expect(targetSize('logo', 'standard', 40, 20)).toEqual({width: 40, height: 20});
  });

  it('[CU0301] preserves transparency while resizing and rejects broken images', async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 512;
    const original = await new Promise<Blob>(resolve => canvas.toBlob(resolve));
    const logo = await processImage(original, 'logo', 'standard');
    const bitmap = await createImageBitmap(logo);
    expect(bitmap.width).toBe(1024);
    expect(bitmap.height).toBe(256);
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0);
    expect(context.getImageData(10, 10, 1, 1).data[3]).toBe(0);
    bitmap.close();
    expect(await processImage(original, 'logo', 'original')).toBe(original);
    await expectAsync(processImage(new Blob(['bad'], {type: 'image/png'}), 'logo', 'standard')).toBeRejected();
  });
});
