/**
 * B 站弹幕 protobuf（DmSegMobileReply）的最小解码器。
 *
 * 只解码展示发送者需要的字段，不引入 protobuf 运行时依赖：
 *   DmSegMobileReply.elems = 1
 *   DanmakuElem.id = 1, progress = 2, mode = 3, fontsize = 4, color = 5,
 *   midHash = 6, content = 7, ctime = 8, weight = 9, action = 10,
 *   pool = 11, idStr = 12, attr = 13
 */

const decoder = new TextDecoder('utf-8');

function readVarint(bytes, start) {
  let value = 0n;
  let shift = 0n;
  let pos = start;

  while (pos < bytes.length) {
    const byte = bytes[pos];
    pos += 1;
    value |= BigInt(byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return { value, pos };
    shift += 7n;
    if (shift > 70n) throw new Error('varint 过长');
  }
  throw new Error('varint 被截断');
}

function skipField(bytes, wireType, start) {
  if (wireType === 0) return readVarint(bytes, start).pos;
  if (wireType === 1) return start + 8;
  if (wireType === 2) {
    const length = readVarint(bytes, start);
    return length.pos + Number(length.value);
  }
  if (wireType === 5) return start + 4;
  throw new Error(`不支持的 wire type: ${wireType}`);
}

function readBytes(bytes, start) {
  const length = readVarint(bytes, start);
  const end = length.pos + Number(length.value);
  if (end > bytes.length) throw new Error('字段长度越界');
  return { end, bytes: bytes.subarray(length.pos, end) };
}

function decodeElem(bytes) {
  const elem = {
    id: '',
    progress: 0,
    mode: 0,
    fontsize: 0,
    color: 0,
    midHash: '',
    content: '',
    ctime: 0,
    pool: 0,
    idStr: ''
  };

  let pos = 0;
  while (pos < bytes.length) {
    const tag = readVarint(bytes, pos);
    pos = tag.pos;
    const field = Number(tag.value >> 3n);
    const wire = Number(tag.value & 7n);

    if (wire === 0) {
      const value = readVarint(bytes, pos);
      pos = value.pos;
      const number = Number(value.value);
      if (field === 1) elem.id = value.value.toString();
      else if (field === 2) elem.progress = number;
      else if (field === 3) elem.mode = number;
      else if (field === 4) elem.fontsize = number;
      else if (field === 5) elem.color = number;
      else if (field === 8) elem.ctime = number;
      else if (field === 11) elem.pool = number;
      continue;
    }

    if (wire === 2) {
      const fieldBytes = readBytes(bytes, pos);
      pos = fieldBytes.end;
      if (field === 6) elem.midHash = decoder.decode(fieldBytes.bytes);
      else if (field === 7) elem.content = decoder.decode(fieldBytes.bytes);
      else if (field === 12) elem.idStr = decoder.decode(fieldBytes.bytes);
      continue;
    }

    pos = skipField(bytes, wire, pos);
  }

  elem.id = elem.idStr || elem.id;
  delete elem.idStr;
  return elem;
}

/**
 * @param {Uint8Array | ArrayBuffer} input
 * @returns {Array<{id:string, progress:number, mode:number, fontsize:number, color:number, midHash:string, content:string, ctime:number, pool:number}>}
 */
export function decodeDmSegReply(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const elems = [];
  let pos = 0;

  while (pos < bytes.length) {
    const tag = readVarint(bytes, pos);
    pos = tag.pos;
    const field = Number(tag.value >> 3n);
    const wire = Number(tag.value & 7n);

    if (field === 1 && wire === 2) {
      const fieldBytes = readBytes(bytes, pos);
      pos = fieldBytes.end;
      elems.push(decodeElem(fieldBytes.bytes));
      continue;
    }
    pos = skipField(bytes, wire, pos);
  }

  return elems;
}
