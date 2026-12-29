export const stubGithubApi = (responses: Record<string, unknown>) =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const path = String(input).replace('https://api.github.com', '');

    return path in responses
      ? new Response(JSON.stringify(responses[path]))
      : new Response('{"message":"Not Found"}', { status: 404 });
  });
