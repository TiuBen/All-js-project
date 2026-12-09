// v6-e-train/utils/getIp.js - 获取真实客户端 IP（公用函数）
// 经 Nginx 反代时 trust proxy 生效，真实 IP 在 x-forwarded-for 首段；直连时取 socket 地址
function getIp(req) {
    const fwd = req.headers["x-forwarded-for"];
    if (fwd) return String(fwd).split(",")[0].trim();
    return req.socket?.remoteAddress || null;
}

module.exports = { getIp };
