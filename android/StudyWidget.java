package com.deepstep.mobile;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

public final class StudyWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        String pkg = context.getPackageName();
        RemoteViews view = new RemoteViews(pkg, context.getResources().getIdentifier("study_widget", "layout", pkg));
        String[] names = {"lessons", "daily", "dashboard"};
        for (int i=0; i<names.length; i++) {
            Intent intent = new Intent(context, MainActivity.class);
            intent.putExtra("widget", names[i]);
            int button = context.getResources().getIdentifier(names[i], "id", pkg);
            view.setOnClickPendingIntent(button, PendingIntent.getActivity(context, i, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        for (int id : ids) manager.updateAppWidget(id, view);
    }
}