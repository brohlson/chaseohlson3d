import { Effect } from 'effect';
import { HttpRouter, HttpServerResponse } from 'effect/http';
import { HtmlServer } from 'effect/ui/html';
import { document } from 'virtual:effect/ui/document';
import { App } from './app.ts';

export default HttpRouter.add(
  'GET',
  '/',
  HtmlServer.renderToHtml(App, {}).pipe(
    Effect.map((rendered) => HttpServerResponse.html(document(rendered))),
  ),
);

export const prerender = ['/'];
