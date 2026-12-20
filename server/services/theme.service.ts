import {promises as fs} from 'node:fs';
import {createHash, randomUUID} from 'node:crypto';
import path from 'node:path';
import {Readable} from 'node:stream';
import {gunzip} from 'node:zlib';
import {promisify} from 'node:util';
import * as tar from 'tar';
import {imageSize} from 'image-size';
import {
    IScreenDesign, IThemeSnapshot, IThemeTemplate, ThemeImage, THEME_IMAGES, THEME_FILE, THEME_ID,
    THEME_IMAGE_BYTES, THEME_IMAGE_PIXELS, isScreenDesign, isSnapshot
} from '../../shared/interfaces/IScreenDesign';
import {StorageError, StorageService} from './storage.service';

type Pictures = Partial<Record<ThemeImage, Buffer>>;
const MANIFEST = 'theme.json';
const MANIFEST_LIMIT = 8192;
const ARCHIVE_LIMIT = 2 * THEME_IMAGE_BYTES + 1024 * 1024;
const invalid = () => new StorageError(400, 'Invalid theme or image');
const missing = () => new StorageError(404, 'Theme or image not found');

async function ensureFolder(dir: string, write: boolean): Promise<void> {
    if (write) {
        await fs.mkdir(dir).catch(e => {
            if (e.code !== 'EEXIST') {
                throw e;
            }
        });
    }
    const stats = await fs.lstat(dir).catch(() => null);
    if (!stats?.isDirectory()) {
        throw missing();
    }
}

async function readFile(file: string, limit = THEME_IMAGE_BYTES): Promise<Buffer> {
    const stats = await fs.lstat(file).catch(() => null);
    if (!stats?.isFile() || stats.size > limit) {
        throw missing();
    }
    return fs.readFile(file);
}

// Publish the manifest last. Interrupted writes cannot replace a working design with a partial one.
async function atomicWrite(file: string, data: Buffer): Promise<void> {
    const temp = path.join(path.dirname(file), '.' + randomUUID() + '.part');
    try {
        const handle = await fs.open(temp, 'wx');
        try {
            await handle.writeFile(data);
            await handle.sync();
        } finally {
            await handle.close();
        }
        await fs.rename(temp, file);
    } finally {
        await fs.unlink(temp).catch(() => undefined);
    }
}

function digest(data: Buffer): string {
    return createHash('sha256').update(data).digest('hex');
}

// Keep the offline update bundle architecture-independent. The browser decodes the upload,
// and the server independently checks file signatures, bounds and end markers on disk and import.
function imageName(data: Buffer): string {
    if (data.length < 24 || data.length > THEME_IMAGE_BYTES) {
        throw invalid();
    }
    const png = data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
        && data.subarray(-12).equals(Buffer.from('0000000049454e44ae426082', 'hex'));
    const jpeg = data.readUInt16BE(0) === 0xffd8 && data.readUInt16BE(data.length - 2) === 0xffd9;
    const webp = data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP'
        && data.readUInt32LE(4) === data.length - 8;
    if (!png && !jpeg && !webp) {
        throw invalid();
    }
    try {
        const {width, height, type} = imageSize(data);
        if (!width || !height || width * height > THEME_IMAGE_PIXELS || type !== (png ? 'png' : jpeg ? 'jpg' : 'webp')) {
            throw invalid();
        }
        return digest(data) + '.' + (jpeg ? 'jpeg' : type);
    } catch {
        throw invalid();
    }
}

function parseManifest(data: Buffer): IThemeSnapshot {
    try {
        const {version, ...value} = JSON.parse(data.toString('utf8'));
        if (version !== 1 || !isSnapshot(value) || value.source) {
            throw invalid();
        }
        return {design: value.design, images: value.images};
    } catch {
        throw invalid();
    }
}

export class ThemeService {
    constructor(private storage: Pick<StorageService, 'themeRoot' | 'gameThemeRoot'>) {}

    private async directory(location: string, id: string): Promise<string> {
        if (!THEME_ID.test(id)) {
            throw invalid();
        }
        const root = await this.storage.themeRoot(location);
        await ensureFolder(root, false);
        const dir = path.join(root, id);
        await ensureFolder(dir, false);
        return dir;
    }

    public async get(locationId: string, id: string): Promise<IThemeTemplate> {
        const dir = await this.directory(locationId, id);
        return {...parseManifest(await readFile(path.join(dir, MANIFEST), MANIFEST_LIMIT)), source: {locationId, id}};
    }

    public async list(location: string): Promise<IThemeTemplate[]> {
        const root = await this.storage.themeRoot(location);
        const entries = await fs.lstat(root).catch(() => null);
        if (!entries?.isDirectory()) {
            return [];
        }
        const themes: IThemeTemplate[] = [];
        for (const id of await fs.readdir(root)) {
            if (THEME_ID.test(id)) {
                // A broken template on a stick must not hide the rest of the library.
                const template = await this.get(location, id).catch(() => null);
                if (template) {
                    themes.push(template);
                }
            }
        }
        return themes.sort((a, b) => a.design.name.localeCompare(b.design.name));
    }

    public async picture(location: string, id: string, file: string): Promise<Buffer> {
        if (!THEME_FILE.test(file)) {
            throw invalid();
        }
        const dir = await this.directory(location, id);
        const data = await readFile(path.join(dir, file));
        if (!file.startsWith(digest(data) + '.')) {
            throw invalid();
        }
        return data;
    }

    public async save(location: string, id: string | undefined, design: IScreenDesign, pictures: Pictures): Promise<IThemeTemplate> {
        if (!isScreenDesign(design) || (id !== undefined && !THEME_ID.test(id))) {
            throw invalid();
        }
        const root = await this.storage.themeRoot(location, true);
        const images: IThemeSnapshot['images'] = {};
        for (const key of THEME_IMAGES) {
            if (pictures[key]) {
                images[key] = imageName(pictures[key]);
            }
        }
        const source = {locationId: location, id: id ?? randomUUID()};
        await ensureFolder(root, true);
        const dir = id ? await this.directory(location, id) : path.join(root, source.id);
        if (!id) {
            await fs.mkdir(dir);
        }
        const previous = id ? await this.get(location, id) : null;
        try {
            for (const key of THEME_IMAGES) {
                if (images[key]) {
                    await atomicWrite(path.join(dir, images[key]), pictures[key]);
                }
            }
            await atomicWrite(path.join(dir, MANIFEST), Buffer.from(JSON.stringify({version: 1, design, images})));
        } catch (e) {
            if (!id) {
                await fs.rm(dir, {recursive: true, force: true}).catch(() => undefined);
            }
            throw e;
        }
        for (const old of Object.values(previous?.images ?? {})) {
            if (!Object.values(images).includes(old)) {
                await fs.unlink(path.join(dir, old)).catch(() => undefined);
            }
        }
        return {source, design, images};
    }

    public async remove(location: string, id: string): Promise<void> {
        await this.storage.themeRoot(location, true);
        const dir = await this.directory(location, id);
        await this.get(location, id);
        // Only remove files owned by this template, even if a user put other files in its folder.
        const files = await fs.readdir(dir);
        if (files.some(file => file !== MANIFEST && !THEME_FILE.test(file))) {
            throw new StorageError(409, 'Theme directory contains other files');
        }
        await fs.unlink(path.join(dir, MANIFEST));
        for (const file of files.filter(name => THEME_FILE.test(name))) {
            await fs.unlink(path.join(dir, file));
        }
        await fs.rmdir(dir);
    }

    public async archive(location: string, id: string): Promise<Readable> {
        const dir = await this.directory(location, id);
        const template = await this.get(location, id);
        const files = [...new Set(Object.values(template.images))];
        for (const file of files) {
            await this.picture(location, id, file);
        }
        return Readable.from(tar.create({cwd: dir, gzip: true, portable: true}, [MANIFEST, ...files]));
    }

    public async importArchive(location: string, data: Buffer): Promise<IThemeTemplate> {
        const pictures: Pictures = {};
        let template: IThemeSnapshot;
        try {
            // Read only three flat, bounded entries into memory. Never unpack paths supplied by the archive.
            const raw = await promisify(gunzip)(data, {maxOutputLength: ARCHIVE_LIMIT});
            const files = new Map<string, Buffer>();
            await new Promise<void>((resolve, reject) => {
                const parser = new tar.Parser({strict: true});
                parser.on('error', reject).on('end', resolve);
                parser.on('entry', (entry: tar.ReadEntry) => {
                    const name = entry.path;
                    if (entry.type !== 'File' || files.size >= 3 || files.has(name)
                        || (name === MANIFEST ? entry.size > MANIFEST_LIMIT : !THEME_FILE.test(name) || entry.size > THEME_IMAGE_BYTES)) {
                        parser.abort(invalid());
                        return;
                    }
                    const chunks: Buffer[] = [];
                    entry.on('data', chunk => chunks.push(chunk));
                    entry.on('end', () => files.set(name, Buffer.concat(chunks)));
                    entry.resume();
                });
                parser.end(raw);
            });
            template = parseManifest(files.get(MANIFEST));
            const expected = new Set([MANIFEST, ...Object.values(template.images)]);
            if (files.size !== expected.size) {
                throw invalid();
            }
            for (const key of THEME_IMAGES) {
                const name = template.images[key];
                if (name) {
                    pictures[key] = files.get(name);
                    if (!pictures[key] || imageName(pictures[key]) !== name) {
                        throw invalid();
                    }
                }
            }
        } catch {
            throw invalid();
        }
        // An import is a new independent template, even on its original box.
        return this.save(location, undefined, template.design, pictures);
    }

    /** Resolve linked images afresh, or pin them under media/ before setup. Nothing binary enters the state. */
    public async prepare(location: string, game: string, snapshot: IThemeSnapshot, copy: boolean, allowMissing: boolean) {
        if (!isSnapshot(snapshot)) {
            throw invalid();
        }
        const {design, source} = snapshot;
        const images = {...snapshot.images};
        const dir = await this.storage.gameThemeRoot(location, game, copy && !!source);
        const current = source && await this.get(source.locationId, source.id).catch(() => null);
        const absent: ThemeImage[] = [];
        const pictures: Pictures = {};
        for (const key of THEME_IMAGES) {
            if (!images[key]) {
                continue;
            }
            try {
                if (source) {
                    const name = current?.images[key];
                    if (!name) {
                        throw missing();
                    }
                    pictures[key] = await this.picture(source.locationId, source.id, name);
                    images[key] = name;
                } else {
                    await ensureFolder(dir, false);
                    pictures[key] = await readFile(path.join(dir, images[key]));
                }
                if (imageName(pictures[key]) !== images[key]) {
                    throw invalid();
                }
            } catch {
                absent.push(key);
                delete pictures[key];
            }
        }
        if (absent.length && !allowMissing) {
            return {missing: absent};
        }
        if (source && copy) {
            await ensureFolder(dir, true);
            for (const key of THEME_IMAGES) {
                if (pictures[key]) {
                    await atomicWrite(path.join(dir, images[key]), pictures[key]);
                } else {
                    delete images[key];
                }
            }
        }
        const custom: IThemeSnapshot = {design, images, ...(!copy && source ? {source} : {})};
        return {custom, missing: absent};
    }
}
