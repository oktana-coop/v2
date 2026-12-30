export const stubGithubApi = (responsesByUrl: Record<string, unknown>) =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);

    return url in responsesByUrl
      ? new Response(JSON.stringify(responsesByUrl[url]))
      : new Response('{"message":"Not Found"}', { status: 404 });
  });
