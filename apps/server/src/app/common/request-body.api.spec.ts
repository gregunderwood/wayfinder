import { Logger } from '@nestjs/common';
import { ApiErrorCode } from '@wayfinder/domain';
import { useTestApp } from '../../testing/test-app';
import { useTestDatabase } from '../../testing/test-database';

const PARSER_LIMIT_BYTES = 100 * 1024;
const JSON_WRAPPER_BYTES = JSON.stringify({ email: '' }).length;

function bodyOfSize(bytes: number): { email: string } {
  return { email: 'x'.repeat(bytes - JSON_WRAPPER_BYTES) };
}

describe('request bodies', () => {
  const database = useTestDatabase();
  const { send } = useTestApp(database);

  it.each(['/auth/login', '/contact-messages'])(
    'answers a body over the limit to %s with a 413, and logs no error',
    async (path) => {
      const logged = vi.spyOn(Logger.prototype, 'error');

      const response = await send('POST', path, {
        body: bodyOfSize(PARSER_LIMIT_BYTES + 1),
      });

      expect(response.status).toBe(413);
      expect(response.body).toEqual({
        code: ApiErrorCode.PayloadTooLarge,
        message: 'request entity too large',
      });
      expect(logged).not.toHaveBeenCalled();
    },
  );

  it('still reads a body at the limit', async () => {
    const response = await send('POST', '/auth/login', {
      body: bodyOfSize(PARSER_LIMIT_BYTES),
    });

    expect(response.status).toBe(400);
  });

  it('answers a charset it cannot read with a 415, and logs no error', async () => {
    const logged = vi.spyOn(Logger.prototype, 'error');

    const response = await send('POST', '/auth/login', {
      contentType: 'application/json; charset=latin1',
      body: {},
    });

    expect(response.status).toBe(415);
    expect(response.body).toEqual(
      expect.objectContaining({ code: ApiErrorCode.UnsupportedMedia }),
    );
    expect(logged).not.toHaveBeenCalled();
  });
});
