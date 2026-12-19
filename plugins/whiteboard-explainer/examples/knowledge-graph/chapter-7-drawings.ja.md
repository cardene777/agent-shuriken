# 第7章の自由画

~~~json
[
  null,
  [
    [
      "question",
      [],
      [
        "box",
        "質問",
        193,
        307,
        270,
        "person",
        "chat",
        {
          "size": 50,
          "height": 100
        }
      ]
    ],
    [
      "graph",
      [],
      [
        "box",
        "つないだ図",
        717,
        307,
        365,
        "place",
        "graph",
        {
          "size": 48,
          "height": 100
        }
      ]
    ],
    [
      "result",
      [],
      [
        "box",
        "答えと根拠",
        1240,
        307,
        386,
        "award",
        "search",
        {"size": 48, "height": 100, "pictureHeight": 151}
      ]
    ],
    [
      "look",
      [
        "question",
        "graph"
      ],
      [
        "arrow",
        "M340 307 H522.5",
        "straight",
        "place"
      ]
    ],
    [
      "answer",
      [
        "graph",
        "result"
      ],
      [
        "arrow",
        "M911.5 307 H1035",
        "straight",
        "award"
      ]
    ]
  ],
  [
    [
      "question",
      [],
      [
        "box",
        "質問",
        148,
        329,
        218,
        "person",
        "chat",
        {
          "size": 47,
          "height": 88
        }
      ]
    ],
    [
      "search",
      [],
      [
        "box",
        "関係する文を探す",
        669,
        329,
        402,
        "place",
        "search",
        {
          "size": 43,
          "height": 88
        }
      ]
    ],
    [
      "write",
      [],
      [
        "box",
        "モデルが答える",
        1258,
        329,
        401,
        "ink",
        "robot",
        {
          "size": 43,
          "height": 88
        }
      ]
    ],
    [
      "find",
      [
        "question",
        "search"
      ],
      [
        "arrow",
        "M269 329 H456",
        "straight",
        "place"
      ]
    ],
    [
      "give",
      [
        "search",
        "write"
      ],
      [
        "arrow",
        "M882 329 H1045.5",
        "straight",
        "ink"
      ]
    ],
    [
      "method",
      [
        "question",
        "search",
        "write"
      ],
      [
        "introduced-label",
        "この流れがRAG",
        702,
        465,
        44,
        "ink"
      ],
      [
        "scope",
        "M148 387 Q151 412 201 411 H1209 Q1255 410 1258 388",
        "place"
      ]
    ]
  ],
  [
    [
      "prize",
      [],
      [
        "box",
        "文書2\n受賞したこと",
        286,
        177,
        392,
        "award",
        "paper",
        {
          "size": 43,
          "height": 130
        }
      ]
    ],
    [
      "research",
      [],
      [
        "box",
        "文書1\n研究した場所",
        1131,
        177,
        397,
        "place",
        "paper",
        {
          "size": 43,
          "height": 130
        }
      ]
    ],
    [
      "same",
      [],
      [
        "box",
        "同じ人のこと？",
        704,
        542,
        355,
        "person",
        null,
        {
          "size": 46,
          "height": 93
        }
      ]
    ],
    [
      "consider-prize",
      [
        "prize",
        "same"
      ],
      [
        "arrow",
        "M286 254 Q465 313 695 483.5",
        "arc",
        "award"
      ]
    ],
    [
      "consider-place",
      [
        "research",
        "same"
      ],
      [
        "arrow",
        "M1131 254 Q943 313 713 483.5",
        "arc",
        "place"
      ]
    ]
  ],
  [
    [
      "graph",
      [],
      [
        "box",
        "つながりを調べる",
        383,
        339,
        431,
        "place",
        "graph",
        {
          "size": 44,
          "height": 98
        }
      ]
    ],
    [
      "evidence",
      [],
      [
        "box",
        "根拠の文を探す",
        1102,
        339,
        414,
        "ink",
        "paper",
        {
          "size": 44,
          "height": 98
        }
      ]
    ],
    [
      "ground",
      [
        "graph",
        "evidence"
      ],
      [
        "arrow",
        "M610.5 339 H883",
        "straight",
        "place"
      ]
    ],
    [
      "method",
      [
        "graph",
        "evidence"
      ],
      [
        "introduced-label",
        "この流れがGraphRAG",
        743,
        482,
        44,
        "ink"
      ],
      [
        "scope",
        "M383 399 Q386 428 429 427 H1055 Q1098 426 1102 399",
        "place"
      ]
    ]
  ],
  [
    [
      "prize",
      [],
      [
        "box",
        "ノーベル物理学賞",
        242,
        320,
        439,
        "award",
        null,
        {
          "size": 44,
          "height": 91
        }
      ]
    ],
    [
      "prize-start",
      ["prize"],
      ["text", "賞が出発点", 242, 198, 38, "award"],
      ["line", "M242 221 V274", "award"]
    ],
    [
      "recipient",
      [],
      [
        "box",
        "受賞者",
        823,
        320,
        236,
        "person",
        "person",
        {
          "size": 49,
          "height": 91
        }
      ]
    ],
    [
      "place",
      [],
      [
        "box",
        "パリ大学",
        1372,
        320,
        272,
        "place",
        null,
        {
          "size": 52,
          "height": 91
        }
      ]
    ],
    [
      "received",
      [
        "recipient",
        "prize"
      ],
      [
        "arrow",
        "M693 320 H473.5",
        "straight",
        "award",
        [
          "1903年受賞",
          584,
          382
        ]
      ],
      [
        "text",
        "文書2",
        584,
        468,
        38,
        "award"
      ],
      [
        "line",
        "M584 404 V448",
        "award"
      ]
    ],
    [
      "reverse-path",
      ["prize", "recipient"],
      ["arrow", "M473.5 311 Q583 190 693 311", "arc", "ink", ["逆にたどる", 583, 205]]
    ],
    [
      "research",
      [
        "recipient",
        "place"
      ],
      [
        "arrow",
        "M953 320 H1224",
        "straight",
        "place",
        [
          "研究した場所",
          1088,
          382
        ]
      ]
    ]
  ],
  [
    [
      "when",
      [],
      [
        "box",
        "受賞した年",
        357,
        165,
        392,
        "award",
        "calendar",
        {
          "size": 49,
          "height": 100
        }
      ]
    ],
    [
      "where",
      [
        "when"
      ],
      [
        "box",
        "研究した場所",
        357,
        438,
        392,
        "place",
        "globe",
        {
          "size": 49,
          "height": 100
        }
      ]
    ],
    [
      "doc2",
      [],
      [
        "box",
        "文書2",
        1119,
        165,
        265,
        "ink",
        "paper",
        {
          "size": 49,
          "height": 100
        }
      ]
    ],
    [
      "doc1",
      [],
      [
        "box",
        "文書1",
        1119,
        438,
        265,
        "ink",
        "paper",
        {
          "size": 49,
          "height": 100
        }
      ]
    ],
    [
      "source-year",
      [
        "when",
        "doc2"
      ],
      [
        "arrow",
        "M565 165 H974.5",
        "straight",
        "award",
        [
          "年を確かめる",
          771,
          112
        ]
      ]
    ],
    [
      "source-place",
      [
        "where",
        "doc1"
      ],
      [
        "arrow",
        "M565 438 H974.5",
        "straight",
        "place",
        [
          "場所を確かめる",
          771,
          385
        ]
      ]
    ]
  ],
  [
    [
      "answer",
      [],
      [
        "box",
        "答えはパリ大学",
        744,
        150,
        641,
        "place",
        "answer",
        {
          "size": 67,
          "height": 117
        }
      ]
    ],
    [
      "doc1",
      [],
      [
        "box",
        "文書1\n研究先を確認",
        253,
        533,
        348,
        "place",
        "paper",
        {
          "size": 44,
          "height": 140,
          "lineSpacing": 63,
          "pictureAt": [142, 364]
        }
      ]
    ],
    [
      "doc2",
      [],
      [
        "box",
        "文書2\n受賞者を特定",
        1235,
        533,
        348,
        "award",
        "paper",
        {
          "size": 44,
          "height": 140,
          "lineSpacing": 63,
          "pictureAt": [1346, 364]
        }
      ]
    ],
    ["identity", [], ["box", "マリー・キュリーと\nキュリー夫人は同じ人", 744, 461, 470, "person", null, {"size": 43, "height": 120, "lineSpacing": 52}]],
    ["identity-evidence", [], ["box", "マリーの伝記\nピエールの手紙", 744, 651, 408, "person", null, {"size": 43, "height": 120, "lineSpacing": 52}]],
    ["identity-source", ["identity-evidence", "identity"], ["line", "M744 591 V521", "person"], ["text", "照合の根拠", 875, 557, 38, "person"]],
    ["identity-for-prize", ["identity", "doc2"], ["line", "M979 461 Q1054 461 1061 533", "person"]],
    [
      "place-source",
      [
        "doc1",
        "answer"
      ],
      [
        "arrow",
        "M253 451 Q482 308 735 221",
        "arc",
        "place"
      ]
    ],
    [
      "prize-source",
      [
        "doc2",
        "answer"
      ],
      [
        "arrow",
        "M1235 451 Q1006 308 753 221",
        "arc",
        "award"
      ]
    ]
  ],
  [
    [
      "person",
      [],
      [
        "box",
        "受賞者",
        196,
        333,
        256,
        "person",
        "person",
        {
          "size": 48,
          "height": 91
        }
      ]
    ],
    [
      "place",
      [],
      [
        "box",
        "パリ大学",
        852,
        120,
        327,
        "place",
        "globe",
        {
          "size": 49,
          "height": 88
        }
      ]
    ],
    [
      "peer",
      [],
      [
        "box",
        "共同研究者",
        806,
        527,
        350,
        "thing",
        "person",
        {
          "size": 47,
          "height": 88
        }
      ]
    ],
    [
      "other",
      [],
      [
        "box",
        "別の研究",
        1341,
        527,
        290,
        "thing",
        null,
        {
          "size": 47,
          "height": 88
        }
      ]
    ],
    [
      "needed",
      [
        "person",
        "place"
      ],
      [
        "arrow",
        "M335.00 333.00 Q455.55 144.98 677.50 120.00",
        "arc",
        "place",
        [
          "研究した場所",
          530,
          91
        ]
      ]
    ],
    [
      "detour",
      [
        "person",
        "peer"
      ],
      [
        "arrow",
        "M335.00 333.00 Q439.24 486.21 620.00 527.00",
        "arc",
        "thing",
        [
          "仮の共同研究",
          520,
          391
        ]
      ]
    ],
    [
      "extra",
      [
        "peer",
        "other"
      ],
      [
        "arrow",
        "M993 527 H1184",
        "straight",
        "thing"
      ]
    ],
    [
      "reject",
      [
        "other"
      ],
      [
        "text",
        "この問いには不要",
        1341,
        613,
        38,
        "thing"
      ]
    ]
  ],
  [
    [
      "year",
      [],
      [
        "box",
        "受賞の年を確認",
        212,
        300,
        380,
        "award",
        "calendar",
        {"size": 43, "height": 91, "pictureHeight": 150}
      ]
    ],
    [
      "place",
      [],
      [
        "box",
        "その人の研究先",
        755,
        300,
        382,
        "place",
        "globe",
        {
          "size": 43,
          "height": 91
        }
      ]
    ],
    [
      "stop",
      [],
      [
        "box",
        "ここで止める",
        1287,
        300,
        348,
        "ink",
        "lock",
        {
          "size": 44,
          "height": 91
        }
      ]
    ],
    [
      "lookup",
      [
        "year",
        "place"
      ],
      [
        "arrow",
        "M414 300 H552",
        "straight",
        "award"
      ]
    ],
    [
      "enough",
      [
        "place",
        "stop"
      ],
      [
        "arrow",
        "M958 300 H1101",
        "straight",
        "place"
      ]
    ]
  ],
  [
    [
      "missing",
      [],
      [
        "box",
        "矢印がない",
        192,
        321,
        281,
        "thing",
        "graph",
        {
          "size": 45,
          "height": 94
        }
      ]
    ],
    [
      "search",
      [],
      [
        "box",
        "文書を探す",
        661,
        321,
        302,
        "place",
        "search",
        {
          "size": 45,
          "height": 94
        }
      ]
    ],
    [
      "unknown",
      [],
      [
        "box",
        "分からない",
        1378,
        321,
        329,
        "ink",
        null,
        {
          "size": 47,
          "height": 94
        }
      ]
    ],
    [
      "look-again",
      [
        "missing",
        "search"
      ],
      [
        "arrow",
        "M344.5 321 H498",
        "straight",
        "place"
      ]
    ],
    [
      "state-limit",
      [
        "search",
        "unknown"
      ],
      [
        "arrow",
        "M824 321 H1201.5",
        "straight",
        "ink",
        [
          "根拠がないとき",
          1012,
          269
        ]
      ]
    ]
  ],
  [
    [
      "one",
      [],
      [
        "box",
        "1つの文で答える",
        263,
        154,
        374,
        "ink",
        "chat",
        {
          "size": 42,
          "height": 88
        }
      ]
    ],
    [
      "join",
      [],
      [
        "box",
        "事実をつないで答える",
        243,
        479,
        445,
        "ink",
        "chat",
        {
          "size": 42,
          "height": 88
        }
      ]
    ],
    [
      "docs",
      [],
      [
        "box",
        "文書を探す",
        807,
        154,
        315,
        "place",
        "paper",
        {
          "size": 46,
          "height": 88
        }
      ]
    ],
    [
      "graph",
      [],
      [
        "box",
        "グラフをたどる",
        807,
        479,
        365,
        "place",
        "graph",
        {
          "size": 43,
          "height": 88
        }
      ]
    ],
    [
      "choose",
      [],
      [
        "box",
        "方法を比べる",
        1348,
        310,
        312,
        "award",
        "table",
        {
          "size": 43,
          "height": 91
        }
      ]
    ],
    [
      "for-one",
      [
        "one",
        "docs"
      ],
      [
        "arrow",
        "M462 154 H637.5",
        "straight",
        "place"
      ]
    ],
    [
      "for-many",
      [
        "join",
        "graph"
      ],
      [
        "arrow",
        "M477.5 479 H612.5",
        "straight",
        "place"
      ]
    ],
    [
      "choose-doc",
      [
        "docs",
        "choose"
      ],
      [
        "arrow",
        "M976.50 145.00 Q1103.80 189.67 1180.00 301.00",
        "arc",
        "thing"
      ]
    ],
    [
      "choose-graph",
      [
        "graph",
        "choose"
      ],
      [
        "arrow",
        "M1001.50 488.00 Q1119.63 434.00 1180.00 319.00",
        "arc",
        "thing"
      ]
    ]
  ]
]
~~~
