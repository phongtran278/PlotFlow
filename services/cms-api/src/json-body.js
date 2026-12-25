// One request budget shared by the Worker and every JSON editor.
export const MAX_JSON_BODY_BYTES=32*1024;
export const jsonBodyBytes=value=>new TextEncoder().encode(JSON.stringify(value)).byteLength;
export const jsonBodyTooLarge=value=>jsonBodyBytes(value)>MAX_JSON_BODY_BYTES;
