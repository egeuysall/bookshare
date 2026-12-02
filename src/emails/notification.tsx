import { Body, Button, Container, Head, Heading, Hr, Html, Preview, Text } from '@react-email/components';
import { APP_NAME } from '../config';

/**
 * One layout for every transactional message. Subject and body come from the event that
 * queued it. Email clients cannot read CSS variables, so colors are left to the client defaults.
 */
export function NotificationEmail({ title, body, url }: { title: string; body: string; url: string }) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{body}</Preview>
      <Body>
        <Container>
          <Text>{APP_NAME}</Text>
          <Heading as="h1">{title}</Heading>
          <Text>{body}</Text>
          <Button href={url}>Open in {APP_NAME}</Button>
          <Hr />
          <Text>Books on {APP_NAME} are always free. Change email settings in your account.</Text>
        </Container>
      </Body>
    </Html>
  );
}
