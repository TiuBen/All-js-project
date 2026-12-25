const path = require("path");
const fs = require("fs");
const multer = require("multer");
const { getRowsByUsername } = require("../utils/excel/readExcelFileByYearMonthAndSelectUserRow");

const UPLOAD_DIR = path.join(__dirname, "../public/ExcelDutyFiles");

function getExcelFilePath(year, month) {
    const possibleExts = [".xlsx", ".xls", ".xlsm"];
    for (const ext of possibleExts) {
        const filePath = path.join(UPLOAD_DIR, `${year}-${month}${ext}`);
        if (fs.existsSync(filePath)) {
            return filePath;
        }
    }
    return null;
}

function getDutyRows(year, month, user) {
    const filePath = getExcelFilePath(year, month);
    if (!filePath) {
        return {
            success: false,
            error: "FILE_NOT_FOUND",
            message: `未找到 ${year}年${parseInt(month) + 1}月的Excel文件`,
            data: null,
        };
    }
    // 2. 读取数据
    try {
        const rows = getRowsByUsername(filePath, user);

        // 3. 检查是否有数据
        if (!rows || rows.length === 0) {
            return {
                success: false,
                error: "USER_NOT_FOUND",
                message: `在Excel中未找到用户 "${user}" 的执勤记录`,
                data: null,
            };
        }

        // 4. 成功返回
        return {
            success: true,
            error: null,
            message: "获取成功",
            data: rows,
            total: rows.length,
        };
    } catch (error) {
        // 5. 异常处理
        console.error("读取Excel文件失败:", error);
        return {
            success: false,
            error: "READ_ERROR",
            message: `读取Excel文件失败: ${error.message}`,
            data: null,
        };
    }
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        if (!fs.existsSync(UPLOAD_DIR)) {
            fs.mkdirSync(UPLOAD_DIR, { recursive: true });
        }
        cb(null, UPLOAD_DIR);
    },
    filename: (req, file, cb) => {
        // 注意：multer 按 multipart 字段到达顺序处理。前端若先 append file 再 append
        // year/month，处理到 file 时 req.body 还是空的，所以这里绝不能依赖 req.body。
        // 命名只做扩展名校验 + 临时名，"year-month.ext" 的正式命名统一放到
        // controller 里做（那时 req.body 已解析完整）。
        const ext = path.extname(file.originalname).toLowerCase();
        const allowedExt = [".xls", ".xlsx", ".xlsm"];
        if (!allowedExt.includes(ext)) {
            return cb(new Error("只允许上传 .xls、.xlsx、.xlsm 文件"));
        }
        // 临时名加时间戳，避免并发上传同名文件互相覆盖
        cb(null, `tmp-${Date.now()}${ext}`);
    },
});

const upload = multer({
    storage,
    limits: {
        fileSize: 8 * 1024 * 1024, // 限制8MB（前端限5MB，在后端限制之内）
    },
});

module.exports = { upload, getDutyRows };
