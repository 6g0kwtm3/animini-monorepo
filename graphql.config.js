import path from "path"

import web from "./apps/web/graphql.config.js"

function mapProject(dir, project) {
	return {
		schema: project.schema.map((schema) => path.resolve(dir, schema)),
		documents: path.resolve(dir, project.documents),
	}
}

/** @type {import("graphql-config").IGraphQLConfig} */
export default { projects: { web: mapProject("./apps/web", web) } }
