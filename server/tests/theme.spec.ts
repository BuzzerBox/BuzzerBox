import {afterEach, beforeEach, test} from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {buffer} from 'node:stream/consumers';
import {Readable} from 'node:stream';
import * as tar from 'tar';
import {IScreenDesign} from '../../shared/interfaces/IScreenDesign';
import {ThemeService} from '../services/theme.service';

let root: string;
let themes: ThemeService;
let logo: Buffer;
const design: IScreenDesign = {name: 'Sommertag', base: 'studio', colors: {text: '#ffac22'}, quality: {}};
// Solid 40 × 20 RGBA PNGs. Keep the tests independent of native graphics libraries.
const pictures = {
    red: 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAYAAAD/Rn+7AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAOklEQVR4nO2UwQ0AMBCC2H9pOobXhId/QlQEL4c1gAGSQeY9s5GQQeZds6Mmg5wMawADJIPMe+bPI3mJezobtYpo4AAAAABJRU5ErkJggg==',
    blue: 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAYAAAD/Rn+7AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAOklEQVR4nO2UwQ0AMBCC2H9pOobXhId/QlRAb4c1gAGaQeY9s5GYQeZds6M2g5wMawADNIPMe+a/I3lPYTobUS+LhgAAAABJRU5ErkJggg==',
    yellow: 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAYAAAD/Rn+7AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAOklEQVR4nO2UwQ0AMBCC2H9pOobXhId/QlQUL4c1gAGaQeY9s5GYQeZds6M2g5wMawADNIPMe+bPI3nWdVcoZatxlgAAAABJRU5ErkJggg=='
};
const image = (color: keyof typeof pictures) => Buffer.from(pictures[color], 'base64');

beforeEach(async () => {
    root = await fs.mkdtemp(path.join(tmpdir(), 'buzzerbox-themes-'));
    themes = new ThemeService({
        themeRoot: async (location, write) => {
            if (location === 'readonly' && write) {
                throw new Error('read-only');
            }
            return path.join(root, location === 'usb:Party' ? 'usb' : location);
        },
        gameThemeRoot: async () => path.join(root, 'game')
    });
    logo = image('red');
});

afterEach(async () => fs.rm(root, {recursive: true, force: true}));

test('[SU0001] exports and imports an independent template with its pictures', async () => {
    const saved = await themes.save('box', undefined, design, {logo, background: image('blue')});
    const archive = await buffer(await themes.archive('box', saved.source.id));
    const copy = await themes.importArchive('usb:Party', archive);
    assert.notEqual(copy.source.id, saved.source.id);
    assert.deepEqual(copy.design, design);
    assert.deepEqual(copy.images, saved.images);
    await themes.remove('box', saved.source.id);
    assert.deepEqual(await themes.list('box'), []);
    assert.deepEqual(await themes.picture('usb:Party', copy.source.id, copy.images.logo), logo);
});

test('[SU0002] pins copied images and follows replacements only for linked images', async () => {
    const saved = await themes.save('usb:Party', undefined, design, {logo});
    const copied = (await themes.prepare('box', 'quiz', saved, true, false)).custom;
    assert.equal(copied.source, undefined);
    const changed = await themes.save('usb:Party', saved.source.id, {...design, title: 'New'}, {logo: image('blue')});
    const linked = (await themes.prepare('box', 'quiz', saved, false, false)).custom;
    assert.deepEqual(linked.design, design);
    assert.equal(linked.images.logo, changed.images.logo);
    assert.notEqual(copied.images.logo, linked.images.logo);
    await fs.rename(path.join(root, 'usb'), path.join(root, 'removed'));
    assert.deepEqual((await themes.prepare('box', 'quiz', copied, false, false)).missing, []);
    assert.deepEqual(await themes.prepare('box', 'quiz', linked, false, false), {missing: ['logo']});
    assert.deepEqual((await themes.prepare('box', 'quiz', linked, true, true)).custom.images, {});
});

test('[SU0003] rejects invalid designs, paths, pictures and read-only storage', async () => {
    const saved = await themes.save('box', undefined, design, {logo});
    await assert.rejects(themes.save('readonly', undefined, design, {}), /read-only/);
    await assert.rejects(themes.save('box', saved.source.id, {...design, colors: {text: 'url(x)'}}, {}));
    await assert.rejects(themes.picture('box', saved.source.id, '../theme.json'));
    await assert.rejects(themes.get('box', '../usb'));
    const source = {...saved.source, locationId: 'usb:../outside'};
    await assert.rejects(themes.prepare('box', 'quiz', {...saved, source}, true, false));
    await assert.rejects(themes.save('box', saved.source.id, design, {logo: logo.subarray(0, 40)}));
    assert.deepEqual(await themes.get('box', saved.source.id), saved);
});

test('[SU0004] refuses malformed archives and unexpected entries before publishing a template', async () => {
    await assert.rejects(themes.importArchive('box', Buffer.from('not gzip')));
    await fs.writeFile(path.join(root, 'unexpected'), 'test');
    const archive = await buffer(Readable.from(tar.create({cwd: root, gzip: true}, ['unexpected'])));
    await assert.rejects(themes.importArchive('box', archive));
    assert.deepEqual(await themes.list('box'), []);
});

test('[SU0005] keeps the previous manifest after an interrupted image write', async () => {
    const saved = await themes.save('box', undefined, design, {logo});
    const other = await themes.save('usb:Party', undefined, design, {logo: image('yellow')});
    await fs.mkdir(path.join(root, 'box', saved.source.id, other.images.logo));
    await assert.rejects(themes.save('box', saved.source.id, {...design, title: 'Interrupted'}, {logo: image('yellow')}));
    assert.deepEqual(await themes.get('box', saved.source.id), saved);
    assert.deepEqual(await themes.picture('box', saved.source.id, saved.images.logo), logo);
});
