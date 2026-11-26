import { EventEmitter } from 'node:events';

export interface MockResponse {
  status: number;
  body: any;
}

export function createTestClient(app: any) {
  return async function (
    endpoint: string,
    options: { method?: string; headers?: Record<string, string>; body?: any; token?: string } = {}
  ): Promise<MockResponse> {
    return new Promise((resolve) => {
      const req: any = new EventEmitter();
      req.method = options.method || 'GET';
      req.url = endpoint;
      req.originalUrl = endpoint;
      req.path = endpoint.split('?')[0];
      req.query = {};
      if (endpoint.includes('?')) {
        const params = new URLSearchParams(endpoint.split('?')[1]);
        params.forEach((v, k) => {
          req.query[k] = v;
        });
      }
      req.headers = {
        'content-type': 'application/json',
        ...(options.headers || {}),
      };
      if (options.token) {
        req.headers['authorization'] = `Bearer ${options.token}`;
      }
      req.body = options.body ? JSON.parse(JSON.stringify(options.body)) : {};
      req.ip = '127.0.0.1';
      req.connection = { remoteAddress: '127.0.0.1' };
      req.socket = { remoteAddress: '127.0.0.1' };

      let statusCode = 200;
      let responseBody: any = null;

      const res: any = new EventEmitter();
      res.statusCode = 200;
      res.status = function (code: number) {
        statusCode = code;
        res.statusCode = code;
        return res;
      };
      res.setHeader = function () {
        return res;
      };
      res.getHeader = function () {};
      res.json = function (data: any) {
        responseBody = data;
        resolve({ status: statusCode, body: responseBody });
      };
      res.send = function (data: any) {
        responseBody = data;
        resolve({ status: statusCode, body: responseBody });
      };
      res.end = function () {
        resolve({ status: statusCode, body: responseBody });
      };

      app.handle(req, res, () => {
        resolve({ status: 404, body: { message: 'Not found' } });
      });
    });
  };
}
