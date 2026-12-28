package com.waiwiser.studylamb;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(StudyLambSoundsPlugin.class);
        registerPlugin(StudyLambGrowthPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
