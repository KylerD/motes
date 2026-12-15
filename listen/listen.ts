import {refOf,track} from '../src/measure/analytics';

// The guides share the radio's anonymous pageview and privacy choices, without loading the player.
track('$pageview',{page:'listening-guide',ref:refOf(new URLSearchParams(location.search))});
