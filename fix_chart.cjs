const fs = require('fs');
const file = 'src/components/ChartWrapper.tsx';

let c = fs.readFileSync(file, 'utf8');

const targetObj = `        let result = mode === 'left' ? data.length - 1 : 0;
        while (left <= right) {
            const mid = Math.floor((left + right) / 2);
            const midTime = data[mid].time;
            if (midTime === time) return mid;
            if (midTime < time) {
                left = mid + 1;
                if (mode === 'right') result = mid;
            } else {
                right = mid - 1;
                if (mode === 'left') result = mid;
            }
        }
        return Math.max(0, Math.min(result, data.length - 1));`;

const replaceObj = `        let floor = 0;
        let ceil = data.length - 1;
        while (left <= right) {
            const mid = Math.floor((left + right) / 2);
            const midTime = data[mid].time;
            if (midTime === time) return mid;
            if (midTime < time) {
                floor = mid;
                left = mid + 1;
            } else {
                ceil = mid;
                right = mid - 1;
            }
        }
        return mode === 'left' ? floor : ceil;`;

// normalize everything
let targetNormal = targetObj.replace(/\r/g, '');
let replaceNormal = replaceObj.replace(/\r/g, '');
let cNormal = c.replace(/\r/g, '');

cNormal = cNormal.replace(targetNormal, replaceNormal);

const targetObj2 = `        const logicalTimes = windowLogicalRef.current?.times || [];
        const alignTimeToActiveSeries = (time: number): number => {
            if (logicalTimes.length === 0) return time;
            if (time <= logicalTimes[0]) return logicalTimes[0];
            if (time >= logicalTimes[logicalTimes.length - 1]) return logicalTimes[logicalTimes.length - 1];
            
            let l = 0, r = logicalTimes.length - 1;
            while (l <= r) {
                const mid = Math.floor((l + r) / 2);
                if (logicalTimes[mid] === time) return time;
                if (logicalTimes[mid] < time) {
                    l = mid + 1;
                } else {
                    r = mid - 1;
                }
            }
            const i1 = Math.min(logicalTimes.length - 1, l);
            const i2 = Math.max(0, r);
            return Math.abs(logicalTimes[i1] - time) < Math.abs(logicalTimes[i2] - time)
                ? logicalTimes[i1]
                : logicalTimes[i2];
        };`;

const replaceObj2 = `        const tfSeconds = parseTimeframe(timeframeRef.current) * 60;
        const alignTimeToActiveSeries = (time: number): number => {
            return Math.floor(time / tfSeconds) * tfSeconds;
        };`;

let targetNormal2 = targetObj2.replace(/\r/g, '');
let replaceNormal2 = replaceObj2.replace(/\r/g, '');

cNormal = cNormal.replace(targetNormal2, replaceNormal2);

fs.writeFileSync(file, cNormal);
console.log('Fixed ChartWrapper!');
