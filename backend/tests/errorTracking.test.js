jest.mock('../src/config/errorTracking', () => ({ reportError: jest.fn(), initErrorTracking: jest.fn(), flushErrors: jest.fn() }));
const { reportError } = require('../src/config/errorTracking');
const errorHandler = require('../src/middleware/errorHandler');
const ErrorResponse = require('../src/utils/errorResponse');

const run = (err) => {
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  errorHandler(err, { method: 'GET', originalUrl: '/x', path: '/x', user: { id: 'u1' } }, res, () => {});
  return res;
};

describe('error reporting', () => {
  beforeEach(() => reportError.mockClear());

  it('reports server errors with the request path and user id only', () => {
    const res = run(new Error('boom'));
    expect(res.status).toHaveBeenCalledWith(500);
    expect(reportError).toHaveBeenCalledWith(expect.any(Error), { method: 'GET', path: '/x', user: 'u1' });
  });

  it('does not report expected errors such as 404s or bad input', () => {
    run(new ErrorResponse('Not found', 404));
    run(Object.assign(new Error('bad id'), { name: 'CastError' }));
    expect(reportError).not.toHaveBeenCalled();
  });
});
