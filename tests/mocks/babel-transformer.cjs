// Stand-in for Metro's Babel transformer: returns what it was given
module.exports = {
	/** @param {{ filename: string; src: string }} args */
	transform: (args) => ({ upstream: true, filename: args.filename, src: args.src }),
	getCacheKey: () => 'mock-upstream'
};
