// Static metadata extracted from OBSTACLE_TABLE for use in Playwright test files.
// Only plain data — no Foundry globals — so this can be imported in Node at discovery time.
//
// Fields mirror OBSTACLE_TABLE exactly; keep in sync with src/static/obstacles.mjs.
export const OBSTACLE_TABLE_META = [
    { name: "Large Log",                        isAutoPerceived: true,  navigateSkill: "Athletics", blocksProgress: false },
    { name: "Haystack",                         isAutoPerceived: true,  navigateSkill: "Climb",     blocksProgress: false },
    { name: "Filthy Puddle",                    isAutoPerceived: false, navigateSkill: "Athletics", blocksProgress: false },
    { name: "Crates of Merchandise",            isAutoPerceived: true,  navigateSkill: "Athletics", blocksProgress: false },
    { name: "Closed Gate",                      isAutoPerceived: true,  navigateSkill: "Climb",     blocksProgress: true  },
    { name: "Pothole",                          isAutoPerceived: false, navigateSkill: "Athletics", blocksProgress: false },
    { name: "Quicksand",                        isAutoPerceived: false, navigateSkill: "Athletics", blocksProgress: false },
    { name: "Passing Goat Herd",                isAutoPerceived: true,  navigateSkill: "Athletics", blocksProgress: false },
    { name: "Bucket Full of Fish Guts",         isAutoPerceived: true,  navigateSkill: "Athletics", blocksProgress: false },
    { name: "Slick of Fish Guts",               isAutoPerceived: true,  navigateSkill: "Athletics", blocksProgress: false },
    { name: "Rotten Floorboards",               isAutoPerceived: false, navigateSkill: "Athletics", blocksProgress: false },
    { name: "Workman on Ladder",                isAutoPerceived: true,  navigateSkill: "Athletics", blocksProgress: false },
    { name: "Unattended Cart",                  isAutoPerceived: true,  navigateSkill: "Climb",     blocksProgress: true  },
    { name: "Unattended Cart Full of Cabbages", isAutoPerceived: true,  navigateSkill: "Climb",     blocksProgress: true  },
    { name: "Scattered Mound of Cabbages",      isAutoPerceived: true,  navigateSkill: "Athletics", blocksProgress: false },
]
