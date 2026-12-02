# 탐사 장비 7종의 연결 명세

공통 디자인은 아이보리 양극산화 금속과 흑연색 세라믹, 골드 열관리 부품, 청록색 상태등입니다. 표면의 볼트·냉각핀·설치 플레이트와 광학/수광/검출 구조를 모델링하여 기능마다 다른 실루엣을 제공합니다. 실제 우주선에 탑재한 기기의 외형을 복제한 제품 도면은 아니며 교육용 창작 장비입니다.

| ID | 외형 및 런타임에서 활용할 노드 |
|---|---|
| optical_camera | 다층 광학 렌즈와 가동 크래들. Optical_pitch_head 노드를 통해 로컬 X축의 렌즈 조준을 연출할 수 있습니다. |
| thermal_imager | 복수 개구부와 열관리 핀. 장비의 양쪽 센서 외형은 계측 채널을 이해하기 위한 장식입니다. |
| radar_altimeter | 패치 배열과 전개 힌지. Radar_deployable_array 노드를 로컬 X축으로 회전할 수 있습니다. |
| spectrometer | 수광 슬릿과 광학 모듈, 신호 표시부. Optical_entrance_slit, Grating_module, Illustrative_spectral_curve. |
| magnetometer | 붐 끝에 놓은 직교 3축 센서. Boom_hinge_axle, Boom_extension, Fluxgate_axis_1~3. |
| particle_detector | 다방향 입자 수집구와 동심 격자. Top_entrance_recess, Entrance_concentric_grid_assembly, Illustrative_energy_bin_assembly. |
| gravity_explorer | 개방형 직교 검출 프레임과 분리된 시험 질량. Proof_mass, Proof_mass_outer_frame, Orthogonal_secondary_frame, Equatorial_pickoff_frame. |

장비는 glTF +Y 방향이 위, +Z 방향이 앞이고 로컬 Y=0 부근이 설치면입니다. 파일의 안정적 식별자 및 실제 모든 노드명은 manifest.json을 참조합니다.

실제 측정치, 분광 파장, 열 범례, 개별 시료의 상태와 가속도는 UI 및 데이터 모델에 연결합니다. 고정 계기 그래픽은 장비 모델의 디자인을 설명합니다. 패널을 열고 닫을 때 계기 모델을 지속적으로 재생성하는 대신, 필요할 때 로드한 뒤 선택한 장비만 렌더합니다. 일곱 아이콘은 각각 같은 모델의 RGBA PNG를 써서 모바일에서도 일관된 실루엣을 제공합니다.
