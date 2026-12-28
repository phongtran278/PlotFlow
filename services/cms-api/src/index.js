import {verifyAccessJwt} from '../../state-api/src/auth.js';
import {createCms} from './api.js';
import {PostgresRepository} from './postgres.js';
import wasm from '@jsquash/webp/codec/dec/webp_dec.wasm';
import {createWebPDecoder} from './webp-decode.js';
export default createCms({decodeMedia:createWebPDecoder(wasm),authenticate:verifyAccessJwt,repositoryFactory:async env=>new PostgresRepository(env.CMS_HYPERDRIVE?.connectionString,env.CMS_ENV)});
