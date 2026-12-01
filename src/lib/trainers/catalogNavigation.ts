interface TrainerCatalogContext {
  query: string
  expanded: string[]
  top: number
}

let catalogContext: TrainerCatalogContext = { query: '', expanded: [], top: 0 }

export function readTrainerCatalogContext() {
  return catalogContext
}

export function rememberTrainerCatalogContext(context: TrainerCatalogContext) {
  catalogContext = context
}
