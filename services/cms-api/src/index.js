import {verifyAccessJwt} from '../../state-api/src/auth.js';
import {createCms} from './api.js';
import {PostgresRepository} from './postgres.js';
export default createCms({authenticate:verifyAccessJwt,repositoryFactory:async env=>new PostgresRepository(env.CMS_HYPERDRIVE?.connectionString)});
