import { expect, test } from 'bun:test';
import { render } from '@react-email/render';
import { NotificationEmail } from '../src/emails/notification';

const props = { title: 'BK-ABC234: Shipped', body: 'USPS tracking 9400100000000000000000.', url: 'http://localhost:3000/orders/BK-ABC234' };

test('transactional email renders HTML and plain text', async () => {
  const html = await render(<NotificationEmail {...props} />);
  const text = await render(<NotificationEmail {...props} />, { plainText: true });
  expect(html).toMatchSnapshot();
  expect(text).toMatchSnapshot();
  expect(text).toContain('USPS tracking');
  expect(text).toContain(props.url);
});
