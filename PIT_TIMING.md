# 进站损失与安全车

这里的损失指相对留在赛道的车辆多花的时间，不是轮胎拆装用时，也不是在维修通道停留的总时间。每场的基准见赛历中的「分站进站损失」。

## 数据来源

- [FIA 铃鹿站进站记录示例](https://www.fia.com/sites/default/files/2025_03_jpn_f1_r0_timing_racepitstopsummary_v01.pdf)：单次进站记录，不能直接作为对留场赛车的时间损失。
- [DataField · Circuit Atlas](https://datafield.dev/formula-one-analytics/appendices/f-circuit-atlas.html)：取各站绿旗损失和维修通道时间中位数，按赛道名匹配。不同赛道和年份样本量不同。
- [DataField · Safety Cars](https://datafield.dev/formula-one-analytics/part-02/chapter-14/)：SC 和 VSC 对绿旗损失的统计比例，以及新加坡的单次 VSC 案例。
- [Formula 1 · 澳大利亚站报道](https://www.formula1.com/en/latest/article/sainz-storms-to-victory-amid-drama-in-australia-as-zhou-retires-and.4ZVm82EhKLMcVIHurBPr8N)：阿隆索 VSC 进站案例。
- [Formula 1 · 旗语](https://www.formula1.com/en/latest/article/the-beginners-guide-to-f1-flags.T5DqOqbWI6S4Va8Y5yMld)：局部黄旗与全场限速的区别。

## 游戏估算

绿旗基准 G 包含标称 3 秒换胎。设维修通道时间为 L，游戏用 0.22 × (L − 23.3) 秒作赛道修正。VSC 节省 35.5% × G 加修正；澳大利亚及新加坡参考个别案例，分别改用 10 和 11.25 秒。SC 节省 45.3% × G 加修正，并设置至少比本站 VSC 多省 0.8 秒的游戏下限。局部黄旗只在游戏的 S3 慢区被进站路线绕过时节省 4.5% × L。实际服务时间差、排队和罚停单算。这些不是官方逐站旗况纪录。

SC 领跑圈时按基准的 1.66 倍，追赶车辆最快 1.29 倍。每段重算差距，追上后跟车，正常跟车间隔约 0.55 秒。VSC 按 1.31 倍圈时，维持原车距。进站、罚停会改变排名和差距。
