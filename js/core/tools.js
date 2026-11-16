/**
 * The tools this workspace offers.
 *
 * One registry so the launcher cards and the header tabs cannot disagree
 * about what exists or what is ready. Pure data - no DOM.
 */

export const TOOLS = [
    {
        id: 'network',
        name: 'Network Map',
        tagline: 'Devices, links, VLANs and power across a site.',
        status: 'ready'
    },
    {
        id: 'rack',
        name: 'Rack Diagram',
        tagline: 'Elevations for each rack, with units and cabling.',
        status: 'planned'
    },
    {
        id: 'servers',
        name: 'Servers',
        tagline: 'Hosts, guests, roles and what each one runs.',
        status: 'planned'
    }
];

export const DEFAULT_TOOL = 'network';

export function getTool(id) {
    return TOOLS.find(t => t.id === id);
}

export function isReady(id) {
    const tool = getTool(id);
    return !!tool && tool.status === 'ready';
}

/** The tool to open for an id that is missing, unknown or not built yet. */
export function resolveTool(id) {
    return isReady(id) ? id : DEFAULT_TOOL;
}
