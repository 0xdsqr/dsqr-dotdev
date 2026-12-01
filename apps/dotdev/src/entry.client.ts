import { Router } from '@effect/ui'
import { BrowserRouter, HtmlHydrate } from '@effect/ui/html'
import { Effect, Layer } from 'effect'
import { App } from './App'
import { AppRoute } from './routes'

const Main = Layer.effectDiscard(
  Effect.gen(function* () {
    const root = yield* HtmlHydrate.hydrateEffect(
      App,
      Router.props(AppRoute),
      document.getElementById('app')!,
      JSON.parse(document.getElementById('state')!.textContent!),
    )
    yield* root.adopted
  }),
).pipe(Layer.provide(BrowserRouter.layer({ routes: AppRoute })))

// A deploy can remove the chunk an old page still points at; reload to pick up the new build.
window.addEventListener('vite:preloadError', () => window.location.reload())

Layer.launch(Main).pipe(Effect.runFork)
