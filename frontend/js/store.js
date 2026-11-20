// 前端共享状态与常量

export const state = {
    settings: {
        together_since: "",
        partner_a_name: "我",
        partner_b_name: "宝宝",
    },
    currentView: "home",
};

export const CATEGORIES = [
    { key: "love", emoji: "❤️", label: "恋爱纪念" },
    { key: "birthday", emoji: "🎂", label: "生日" },
    { key: "festival", emoji: "🎊", label: "节日" },
    { key: "travel", emoji: "✈️", label: "旅行" },
    { key: "family", emoji: "🏡", label: "家庭" },
    { key: "other", emoji: "✨", label: "其他" },
];

export function categoryMeta(key) {
    return CATEGORIES.find((item) => item.key === key) || CATEGORIES[CATEGORIES.length - 1];
}

// 中国省级行政区（名称与地图数据保持一致）
export const PROVINCES = [
    "北京", "天津", "河北", "山西", "内蒙古", "辽宁", "吉林", "黑龙江",
    "上海", "江苏", "浙江", "安徽", "福建", "江西", "山东", "河南",
    "湖北", "湖南", "广东", "广西", "海南", "重庆", "四川", "贵州",
    "云南", "西藏", "陕西", "甘肃", "青海", "宁夏", "新疆", "台湾",
    "香港", "澳门",
];
