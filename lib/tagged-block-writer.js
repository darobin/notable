import { DataWriter, TagType, LwwValue, UnexpectedBlockError } from './tagged-block-common.js';

export class TaggedBlockWriter {
  constructor () {
    this._data = new DataWriter();
    this._inBlock = false;
    this.options = {};
  }

  get data () { return this._data; }
  getBuffer () { return this._data.getBuffer(); }
  writeHeader () { this._data.writeHeader(); }

  writeBlock (blockType, minVersion, currentVersion, fn) {
    if (this._inBlock) throw new UnexpectedBlockError('Already in a block');
    const prev = this._data;
    const blockWriter = new DataWriter();
    this._data = blockWriter;
    this._inBlock = true;
    try { fn(); }
    finally { this._data = prev; }
    this._inBlock = false;
    const buf = blockWriter.getBuffer();
    prev.writeUint32(buf.length);
    prev.writeUint8(0);
    prev.writeUint8(minVersion);
    prev.writeUint8(currentVersion);
    prev.writeUint8(blockType);
    prev.writeBytes(buf);
  }

  writeSubblock (index, fn) {
    const prev = this._data;
    const sub = new DataWriter();
    this._data = sub;
    try { fn(); }
    finally { this._data = prev; }
    const buf = sub.getBuffer();
    prev.writeTag(index, TagType.Length4);
    prev.writeUint32(buf.length);
    prev.writeBytes(buf);
  }

  writeId (index, value) { this._data.writeTag(index, TagType.ID); this._data.writeCrdtId(value); }
  writeBool (index, value) { this._data.writeTag(index, TagType.Byte1); this._data.writeBool(value); }
  writeByte (index, value) { this._data.writeTag(index, TagType.Byte1); this._data.writeUint8(value); }
  writeInt (index, value) { this._data.writeTag(index, TagType.Byte4); this._data.writeUint32(value); }
  writeFloat (index, value) { this._data.writeTag(index, TagType.Byte4); this._data.writeFloat32(value); }
  writeDouble (index, value) { this._data.writeTag(index, TagType.Byte8); this._data.writeFloat64(value); }

  writeColor (index, value) {
    const [r, g, b, a] = value;
    this.writeInt(index, (b | (g << 8) | (r << 16) | (a << 24)) >>> 0);
  }

  writeLwwBool (index, value) {
    this.writeSubblock(index, () => { this.writeId(1, value.timestamp); this.writeBool(2, value.value); });
  }
  writeLwwByte (index, value) {
    this.writeSubblock(index, () => { this.writeId(1, value.timestamp); this.writeByte(2, value.value); });
  }
  writeLwwFloat (index, value) {
    this.writeSubblock(index, () => { this.writeId(1, value.timestamp); this.writeFloat(2, value.value); });
  }
  writeLwwId (index, value) {
    this.writeSubblock(index, () => { this.writeId(1, value.timestamp); this.writeId(2, value.value); });
  }
  writeLwwString (index, value) {
    this.writeSubblock(index, () => { this.writeId(1, value.timestamp); this.writeString(2, value.value); });
  }

  writeString (index, value) {
    this.writeSubblock(index, () => {
      const bytes = Buffer.from(value, 'utf8');
      this._data.writeVarint(bytes.length);
      this._data.writeBool(true);
      this._data.writeBytes(bytes);
    });
  }

  writeStringWithFormat (index, text, fmt) {
    this.writeSubblock(index, () => {
      const bytes = Buffer.from(text, 'utf8');
      this._data.writeVarint(bytes.length);
      this._data.writeBool(true);
      this._data.writeBytes(bytes);
      this.writeInt(2, fmt);
    });
  }

  writeIntPair (index, value) {
    this.writeSubblock(index, () => {
      this._data.writeUint32(value[0]);
      this._data.writeUint32(value[1]);
    });
  }
}
