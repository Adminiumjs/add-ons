import type { PostingInput, PostingOutput } from '@adminium/add-on-contracts';

export function rows(_input: PostingInput): PostingOutput {
  return { rows: [] } as unknown as PostingOutput;
}
