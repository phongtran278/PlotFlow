import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

test('media optimizer preserves original, URL, alpha, and tiles', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plotflow-media-'));
  try {
    const tools = path.join(root, 'tools');
    fs.mkdirSync(tools);
    fs.symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), path.join(root, 'node_modules'), 'dir');
    const source = fileURLToPath(new URL('../optimize-built-media.mjs', import.meta.url));
    fs.copyFileSync(source, path.join(tools, 'optimize-built-media.mjs'));
    const originals = path.join(root, 'originals');
    const dist = path.join(root, 'dist');
    fs.mkdirSync(originals);
    const house = path.join(dist, 'assets/houses');
    const alias = path.join(dist, 'assets/library/houses');
    const tiles = path.join(dist, 'masterplan/tiles');
    for (const dir of [house, alias, tiles]) fs.mkdirSync(dir, {recursive: true});
    const width=640, height=960;
    const raw=Buffer.alloc(width*height*4);
    let seed=123456;
    for(let i=0;i<raw.length;i+=4) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      raw[i]=seed>>>24;raw[i+1]=seed>>>16;raw[i+2]=seed>>>8;raw[i+3]=(i%16===0)?0:255;
    }
    const input=await sharp(raw,{raw:{width,height,channels:4}}).png().toBuffer();
    const original=path.join(originals,'house.png');
    fs.writeFileSync(original,input);
    const files=[path.join(house,'house.png'),path.join(alias,'house.png')];
    for (const f of files) fs.writeFileSync(f,input);
    // Already within the configured byte target and smaller than 400 pixels.
    const small = path.join(house, 'small.png');
    const smallInput = await sharp({ create: { width: 96, height: 64, channels: 4,
      background: { r: 73, g: 120, b: 199, alpha: 0.55 } } }).png({ compressionLevel: 0 }).toBuffer();
    assert.ok(smallInput.length < 0.1 * 1024 * 1024);
    fs.writeFileSync(small, smallInput);
    const tile=path.join(tiles,'tile.png');
    fs.writeFileSync(tile,input);
    const run = (maxWidth) => spawnSync(process.execPath,[path.join(tools,'optimize-built-media.mjs')],{
      env:{...process.env,PLOTFLOW_MEDIA_MAX_WIDTH:maxWidth,PLOTFLOW_MEDIA_TARGET_MIB:'0.1',
        PLOTFLOW_MEDIA_CACHE_DIR:path.join(root,'cache')},
      encoding:'utf8'
    });
    const command = run('400');
    assert.equal(command.status,0,command.stdout+'\n'+command.stderr);
    for(const f of files){
      const info=await sharp(f).metadata();
      assert.equal(info.format,'png');
      assert.equal(info.hasAlpha,true);
      assert.ok(Math.max(info.width,info.height)<=400);
      assert.ok(fs.statSync(f).size<input.length);
    }
    const smallInfo = await sharp(small).metadata();
    assert.equal(smallInfo.hasAlpha, true);
    assert.equal(smallInfo.width, 96);
    assert.equal(smallInfo.height, 64);
    assert.ok(fs.statSync(small).size < smallInput.length);
    const report = JSON.parse(fs.readFileSync(path.join(root, 'media-optimization-report.json'), 'utf8'));
    assert.equal(report.scanned, 3);
    assert.equal(report.optimized, 3);
    assert.equal(report.cacheHits, 1); // The alias is identical to the house image.
    const expected = fs.readFileSync(small);
    for (const f of files) fs.writeFileSync(f, input);
    fs.writeFileSync(small, smallInput);
    const cached = run('400');
    assert.equal(cached.status, 0, cached.stderr || cached.stdout);
    const cachedReport = JSON.parse(fs.readFileSync(path.join(root, 'media-optimization-report.json'), 'utf8'));
    assert.equal(cachedReport.cacheHits, 3);
    assert.equal(cachedReport.bytesAfter, report.bytesAfter);
    assert.deepEqual(fs.readFileSync(small), expected);

    fs.writeFileSync(small, smallInput);
    const changedWidth = run('500');
    assert.equal(changedWidth.status, 0, changedWidth.stderr || changedWidth.stdout);
    const changedReport = JSON.parse(fs.readFileSync(path.join(root, 'media-optimization-report.json'), 'utf8'));
    assert.equal(changedReport.cacheHits, 0);

    assert.deepEqual(fs.readFileSync(original),input);
    assert.deepEqual(fs.readFileSync(tile),input);
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
});
