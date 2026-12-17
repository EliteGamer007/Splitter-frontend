import React from 'react';
import {render, screen, within} from '@testing-library/react';
import ThreadPage from '@/components/pages/ThreadPage';
import {postApi} from '@/lib/api';

jest.mock('@/components/ui/theme-provider', () => ({useTheme: () => ({theme: 'dark'})}));
jest.mock('@/lib/api', () => ({postApi: {getPost: jest.fn(), getReplies: jest.fn()}}));

test('signed-in viewers see the remote origin and the current thread count', async () => {
  localStorage.clear();
  postApi.getPost.mockResolvedValue({id: 'post', username: 'alice', content: 'Sunrise ride?', visibility: 'public', total_reply_count: 1});
  postApi.getReplies.mockResolvedValue([{
    id: 'note', username: 'bob', author_did: 'https://bravo.test/ap/users/bob',
    content: 'See you there', is_remote: true,
  }]);
  render(<ThreadPage postId="post" postData={{id: 'post', replies: 0}} userData={{id: 'alice'}} />);
  const reply = (await screen.findByText('See you there')).closest('.reply-item');
  expect(within(reply).getByText('bravo.test')).toBeInTheDocument();
  expect(within(reply).queryByRole('button', {name: 'Reply'})).toBeNull();
  expect(screen.getAllByText('1 Reply')).toHaveLength(2);
  expect(screen.getByPlaceholderText('Reply to @alice...')).toBeInTheDocument();
  expect(localStorage.length).toBe(0);
});
